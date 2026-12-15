import { cellCenter, getLanes, getNearestLane, isWaterAt, validatePlacement } from "../game/grid.js";
import {
    getProfile,
    saveProfile,
    selectableCards,
    deckCards,
    cardStarBonus,
    getSelectedHeroId,
    ownedHeroSkills,
    emptyModifiers,
    computeModifiers,
    computeReward,
    grantCurrency,
    recordCampaignVictory,
    recordBattle,
    campaignBestTimeTotal,
} from "./progression.js";
import { resolveCampaignLevel, getBuffDefs, getMechanicDefs, objectiveText } from "./campaign.js";
import { canPlacePopulation } from "./population.js";
import { COMBAT, ECONOMY, createDifficultyPresets } from "../config/balance.js";
import { reportBattleScore } from "../services/leaderboard.js";
import { scheduleCloudSync } from "../services/cloudSave.js";

/** 难度只影响敌方收入、出手频率与单位强度，不改变玩家操作规则。 */
export const DIFFICULTIES = createDifficultyPresets();

export const DIFFICULTY_BY_ID = {};
for (let i = 0; i < DIFFICULTIES.length; i += 1) {
    DIFFICULTY_BY_ID[DIFFICULTIES[i].id] = DIFFICULTIES[i];
}

const HAND_REFILL_SECONDS = COMBAT.handRefillSeconds;
const MAX_UNITS = COMBAT.maxUnits;
const MAX_EFFECTS = COMBAT.maxEffects;
const MAX_PROJECTILES = COMBAT.maxProjectiles;
const MAX_GOLD = COMBAT.maxGold;
const BASE_ATTACK_RANGE = COMBAT.baseAttackRange;
const BASE_ATTACK_DAMAGE = COMBAT.baseAttackDamage;
const BASE_ATTACK_INTERVAL = COMBAT.baseAttackInterval;
const MAX_BUILDING_LEVEL = COMBAT.buildingMaxLevel;
const HERO_AGGRO_PADDING = COMBAT.heroAggroPadding;
const HERO_START_DELAY = COMBAT.heroStartDelay;

let uidCounter = 1;
function nextUid(prefix) {
    uidCounter += 1;
    return prefix + uidCounter;
}

function clamp(value, min, max) {
    if (value < min) return min;
    if (value > max) return max;
    return value;
}

function rand(min, max) {
    return min + Math.random() * (max - min);
}

function shuffle(list) {
    for (let i = list.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = list[i];
        list[i] = list[j];
        list[j] = tmp;
    }
    return list;
}

export function findCard(race, cardId) {
    if (!race || !race.cards) return null;
    for (let i = 0; i < race.cards.length; i += 1) {
        if (race.cards[i].id === cardId) return race.cards[i];
    }
    return null;
}

function findHandSlot(state, uid) {
    if (!uid) return null;
    for (let i = 0; i < state.hand.length; i += 1) {
        if (state.hand[i].uid === uid) return state.hand[i];
    }
    return null;
}

function createBaseEntity(team, mapBase, hpMul) {
    const maxHp = Math.max(1, Math.round(mapBase.hp * (hpMul || 1)));
    return {
        entityType: "base",
        team: team,
        x: mapBase.x,
        y: mapBase.y,
        name: mapBase.name || "城堡",
        hp: maxHp,
        maxHp: maxHp,
        atkTimer: 0,
        flash: 0,
        sweep: 0,
    };
}

function emptyStats() {
    return {
        elapsed: 0,
        built: 0,
        trained: 0,
        kills: 0,
        losses: 0,
        razed: 0,
        upgraded: 0,
        goldEarned: 0,
        unitsAlive: 0,
        skillUses: 0,
    };
}

function emptyView() {
    return {
        cameraX: 0,
        targetX: 0,
        scale: 1,
        viewW: 420,
        stageW: 0,
        stageH: 0,
    };
}

function emptyRuntime() {
    return {
        buildings: [],
        units: [],
        projectiles: [],
        effects: [],
        floaters: [],
        selectedUid: null,
        placing: null,
        carts: [],
        spells: [],
        result: null,
        heroMode: false,
        heroInput: { x: 0, y: 0 },
        heroState: null,
        campaign: null,
        playerMods: null,
        playerCards: [],
    };
}

function pickEnemyRace(data, race, enemyRaceId) {
    if (enemyRaceId && data.racesById[enemyRaceId]) return data.racesById[enemyRaceId];
    if (data.racesById[race.rival]) return data.racesById[race.rival];
    for (let i = 0; i < data.races.length; i += 1) {
        if (data.races[i].id !== race.id) return data.races[i];
    }
    return race;
}

export function normalizeSelection(data, selection, profile) {
    const source = selection || {};
    const profileRef = profile || getProfile();
    const mode = source.mode === "campaign" ? "campaign" : "normal";
    const race = data.racesById[source.raceId] || data.races[0];
    const level = Math.max(1, Math.floor(Number(source.level || source.campaignLevel) || 1));
    const campaign = mode === "campaign" ? resolveCampaignLevel(data.campaign, level) : null;
    const map =
        data.mapsById[campaign ? campaign.mapId : source.mapId] ||
        data.maps[0];
    const diff = DIFFICULTY_BY_ID[source.difficultyId] || DIFFICULTY_BY_ID.veteran;
    const enemyRaceId =
        campaign && campaign.enemyRaceId
            ? campaign.enemyRaceId
            : source.enemyRaceId && data.racesById[source.enemyRaceId]
            ? source.enemyRaceId
            : race.rival;
    const hero = data.heroesById[source.heroId];
    const heroId =
        hero && hero.raceId === race.id
            ? hero.id
            : getSelectedHeroId(profileRef, data, race.id);
    const buffs = Array.isArray(source.buffs) ? source.buffs.slice() : [];
    return {
        mode: mode,
        raceId: race.id,
        mapId: map.id,
        difficultyId: diff.id,
        enemyRaceId: enemyRaceId,
        heroId: heroId,
        level: campaign ? level : 0,
        buffs: buffs,
    };
}

export function createMenuWorld(data) {
    const race = data.races[0];
    const enemyRace = pickEnemyRace(data, race, null);
    const map = data.maps[0];
    const runtime = emptyRuntime();
    const profile = getProfile();
    const mods = computeModifiers(profile, data.meta, []);
    return Object.assign(runtime, {
        mode: "menu",
        active: false,
        config: null,
        race: race,
        enemyRace: enemyRace,
        map: map,
        diff: DIFFICULTY_BY_ID.veteran,
        handSize: data.handSize,
        baseIncomePerSec: data.baseIncomePerSec,
        startGold: data.startGold,
        view: emptyView(),
        time: 0,
        gold: 0,
        aiGold: 0,
        hand: [],
        deckQueue: [],
        playerBase: createBaseEntity("player", map.bases.player, mods.baseHpMul),
        enemyBase: createBaseEntity("enemy", map.bases.enemy, 1),
        ai: {
            gold: 0,
            think: COMBAT.enemyThinkInitial,
            incomeMul: 1,
            built: 0,
        },
        stats: emptyStats(),
        playerMods: mods,
        playerCards: selectableCards(profile, race),
        heroState: null,
        campaign: null,
        rewardSettled: false,
        seq: 1,
        uidSeq: 1,
    });
}

function buildInitialHand(cards, handSize) {
    const source = cards && cards.length ? cards : [];
    const ids = source.map(function (card) { return card.id; });
    shuffle(ids);
    const handIds = ids.splice(0, Math.min(handSize, ids.length));
    let cheapId = null;
    let cheapest = null;
    for (let i = 0; i < source.length; i += 1) {
        if (!cheapest || source[i].cost < cheapest.cost) cheapest = source[i];
    }
    if (cheapest) cheapId = cheapest.id;
    let hasCheap = false;
    for (let i = 0; i < handIds.length; i += 1) {
        let card = null;
        for (let c = 0; c < source.length; c += 1) {
            if (source[c].id === handIds[i]) card = source[c];
        }
        if (card && card.cost <= 6) hasCheap = true;
    }
    if (!hasCheap && cheapId && handIds.length) {
        const queueIndex = ids.indexOf(cheapId);
        if (queueIndex >= 0) {
            ids[queueIndex] = handIds[0];
            handIds[0] = cheapId;
        }
    }
    const hand = [];
    for (let i = 0; i < handIds.length; i += 1) {
        hand.push({ uid: nextUid("c"), cardId: handIds[i], refill: 0 });
    }
    return { hand: hand, deckQueue: ids };
}

function diffFromCampaign(levelDef) {
    const enemy = levelDef.enemy;
    return {
        id: "campaign",
        name: "主线敌军",
        label: levelDef.title,
        desc: levelDef.subtitle,
        incomeMul: enemy.incomeMul,
        thinkMin: enemy.thinkMin,
        thinkMax: enemy.thinkMax,
        hpMul: enemy.hpMul,
        dmgMul: enemy.dmgMul,
        baseHpMul: enemy.baseHpMul,
        buildMul: enemy.buildMul,
        maxBuildings: enemy.maxBuildings,
    };
}

function createHeroState(data, raceId, heroId, profile) {
    const heroes = data.heroesByRace[raceId] || [];
    let hero = data.heroesById[heroId];
    if (!hero || hero.raceId !== raceId) hero = heroes.length ? heroes[0] : null;
    if (!hero) return null;
    const leveling = data.heroLeveling || {};
    const owned = ownedHeroSkills(profile, hero);
    const skills = [];
    for (let i = 0; i < owned.length; i += 1) {
        const skill = owned[i];
        skills.push({
            id: skill.id,
            name: skill.name,
            icon: skill.icon,
            desc: skill.desc,
            type: skill.type,
            cooldown: skill.cooldown || 10,
            remaining: 0,
            level: skill.level || 1,
            def: skill,
        });
    }
    return {
        heroId: hero.id,
        raceId: hero.raceId,
        name: hero.name,
        title: hero.title,
        emblem: hero.emblem,
        art: hero.baseArt || hero.art,
        scale: hero.scale || 1.4,
        color: hero.color || "#ffd166",
        heroDef: hero,
        spawnTimer: HERO_START_DELAY,
        alive: false,
        respawnTimer: 0,
        respawnTotal: hero.respawnTime != null ? hero.respawnTime : COMBAT.heroRespawnDefault,
        level: 1,
        xp: 0,
        xpNext: leveling.xpBase || 70,
        maxLevel: leveling.maxLevel || 10,
        hpPerLevel: leveling.hpPerLevel || 0.14,
        dmgPerLevel: leveling.dmgPerLevel || 0.1,
        xpStep: leveling.xpStep || 45,
        skills: skills,
        buffDmgTimer: 0,
        buffSpeedTimer: 0,
        buffDmgBonus: 0,
        buffSpeedBonus: 0,
    };
}

export function createBattleWorld(data, selection, profileInput) {
    const profile = profileInput || getProfile();
    const sel = normalizeSelection(data, selection, profile);
    const race = data.racesById[sel.raceId];
    const enemyRace = pickEnemyRace(data, race, sel.enemyRaceId);
    const map = data.mapsById[sel.mapId] || data.maps[0];
    const campaignLevel = sel.mode === "campaign" ? resolveCampaignLevel(data.campaign, sel.level) : null;
    const diff = campaignLevel ? diffFromCampaign(campaignLevel) : DIFFICULTY_BY_ID[sel.difficultyId];
    const buffDefs = getBuffDefs(data.campaign, sel.buffs);
    const mods = computeModifiers(profile, data.meta, buffDefs);
    const playerCards = deckCards(profile, race);
    const starBonus = cardStarBonus(profile, data.meta);
    const initial = buildInitialHand(playerCards, data.handSize);
    const heroState = createHeroState(data, race.id, sel.heroId, profile);
    const mechanics = campaignLevel ? campaignLevel.enemy.mechanics.slice() : [];
    const startGold = data.startGold + (mods.startGold || 0);
    const runtime = emptyRuntime();
    return Object.assign(runtime, {
        mode: campaignLevel ? "campaign" : "battle",
        active: true,
        config: sel,
        race: race,
        enemyRace: enemyRace,
        map: map,
        diff: diff,
        handSize: data.handSize,
        baseIncomePerSec: data.baseIncomePerSec,
        basePopulation: ECONOMY.basePopulation,
        startGold: startGold,
        view: emptyView(),
        time: 0,
        gold: startGold,
        aiGold: startGold,
        hand: initial.hand,
        deckQueue: initial.deckQueue,
        playerBase: createBaseEntity("player", map.bases.player, mods.baseHpMul),
        enemyBase: createBaseEntity("enemy", map.bases.enemy, diff.baseHpMul),
        ai: {
            gold: startGold,
            think: COMBAT.enemyThinkInitial,
            incomeMul: diff.incomeMul,
            built: 0,
        },
        stats: emptyStats(),
        playerMods: mods,
        playerCards: playerCards,
        cardStarBonus: starBonus,
        heroState: heroState,
        heroModeUsed: false,
        campaign: campaignLevel
            ? Object.assign({}, campaignLevel, {
                  buffs: sel.buffs.slice(),
                  buffDefs: buffDefs,
                  mechanics: mechanics,
                  mechanicDefs: getMechanicDefs(data.campaign, mechanics),
                  meteorTimer: 14,
                  reinforceTimer: COMBAT.reinforcementFirstSec,
                  reinforceWarn: null,
                  cartTimer: COMBAT.supplyCartIntervalSec * 0.5,
              })
            : null,
        rewardSettled: false,
        seq: 1,
        uidSeq: 1,
    });
}

function addEffect(state, type, x, y, options) {
    if (state.effects.length > MAX_EFFECTS) state.effects.shift();
    const opts = options || {};
    state.effects.push({
        type: type,
        x: x,
        y: y,
        age: 0,
        duration: opts.duration || 0.45,
        color: opts.color || "#ffe6a8",
        size: opts.size || 12,
        dir: opts.dir || 1,
        kind: opts.kind || "",
    });
}

function addFloater(state, text, x, y, color) {
    if (state.floaters.length > 26) state.floaters.shift();
    state.floaters.push({
        text: text,
        x: x,
        y: y,
        age: 0,
        duration: 1.25,
        color: color || "#ffe28a",
    });
}

function buildAt(state, team, card, gx, gy, buildMul) {
    const center = cellCenter(state.map, team, gx, gy);
    const race = team === "player" ? state.race : state.enemyRace;
    const fortifyMul = team === "enemy" && hasMechanic(state, "fortified") ? COMBAT.mechanicFortifiedMul : 1;
    const star = team === "player" && state.cardStarBonus ? state.cardStarBonus[card.id] : null;
    const starHpMul = star ? star.hpMul : 1;
    const starBuildMul = star ? star.buildMul : 1;
    const maxHp = Math.max(1, Math.round(card.hp * fortifyMul * starHpMul));
    const building = {
        entityType: "building",
        id: state.seq,
        team: team,
        raceId: race.id,
        race: race,
        cardId: card.id,
        card: card,
        gx: gx,
        gy: gy,
        x: center.x,
        y: center.y,
        level: 1,
        pow: 1,
        hp: maxHp,
        maxHp: maxHp,
        starHpMul: starHpMul,
        buildTime: Math.max(0.6, card.buildTime * (buildMul || 1) * starBuildMul),
        buildElapsed: 0,
        complete: false,
        dead: false,
        spawnTimer: 0,
        attackTimer: 0,
        incomeTimer: 0,
        auraPulse: 0,
        flash: 0,
        hitFlash: 0,
        spawnFlash: 0,
    };
    state.seq += 1;
    state.buildings.push(building);
    return building;
}

function findBuildingAt(state, team, gx, gy) {
    for (let i = 0; i < state.buildings.length; i += 1) {
        const building = state.buildings[i];
        if (!building.dead && building.team === team && building.gx === gx && building.gy === gy) {
            return building;
        }
    }
    return null;
}

function upgradeCost(card, level) {
    return Math.max(1, Math.round(card.cost * (COMBAT.upgradeCostBase + COMBAT.upgradeCostStep * level)));
}

function upgradeBuilding(state, building, card) {
    const nextLevel = Math.min(MAX_BUILDING_LEVEL, (building.level || 1) + 1);
    const pow = 1 + COMBAT.buildingUpgradeHpGrowth * (nextLevel - 1);
    const fortifyMul = building.team === "enemy" && hasMechanic(state, "fortified") ? COMBAT.mechanicFortifiedMul : 1;
    const oldMax = building.maxHp;
    const newMax = Math.max(1, Math.round(card.hp * fortifyMul * pow * (building.starHpMul || 1)));
    building.level = nextLevel;
    building.pow = pow;
    building.maxHp = newMax;
    building.hp = Math.min(newMax, building.hp + Math.max(0, newMax - oldMax));
    building.complete = true;
    building.flash = 0.35;
    addEffect(state, "upgrade", building.x, building.y, {
        color: "#ffe6a0",
        size: 26,
        duration: 0.8,
    });
    addFloater(state, "升级 Lv." + nextLevel, building.x, building.y - 40, "#ffe6a0");
    return building;
}

function hasMechanic(state, id) {
    if (!state.campaign || !state.campaign.mechanics) return false;
    return state.campaign.mechanics.indexOf(id) >= 0;
}

function inspectionForCard(state, card, gx, gy, gold) {
    if (card.kind === "spell") return { ok: false, reason: "法术卡请拖到战场上释放" };
    const baseCheck = validatePlacement(state, "player", gx, gy);
    if (baseCheck.occupied && baseCheck.building) {
        const existing = baseCheck.building;
        if (existing.cardId !== card.id) {
            return { ok: false, reason: "该格已有其他建筑，使用同名卡可升级", upgrade: false };
        }
        if (!existing.complete) {
            return { ok: false, reason: "建造完成后才能升级", upgrade: true, level: existing.level || 1 };
        }
        const level = existing.level || 1;
        if (level >= MAX_BUILDING_LEVEL) {
            return { ok: false, reason: "该建筑已满级", upgrade: true, level: level };
        }
        const cost = upgradeCost(card, level);
        if (gold + 1e-6 < cost) {
            return { ok: false, reason: "升级需要 " + cost + " 金币", upgrade: true, level: level, cost: cost };
        }
        return { ok: true, reason: "", upgrade: true, level: level, cost: cost, building: existing };
    }
    if (!baseCheck.ok) return { ok: false, reason: baseCheck.reason, upgrade: false };
    if (card.kind === "producer") {
        const population = canPlacePopulation(state, "player", card);
        if (!population.ok) return { ok: false, reason: population.reason, upgrade: false };
    }
    if (gold + 1e-6 < card.cost) return { ok: false, reason: "金币不足", upgrade: false };
    return { ok: true, reason: "", upgrade: false, cost: card.cost };
}

function spawnProjectile(state, from, target, dmg, team, kind, origin) {
    if (!target || target.dead) return;
    const originY = from.entityType === "unit" ? from.y - 10 : from.y - 30;
    state.projectiles.push({
        x: from.x,
        y: originY,
        target: target,
        dmg: dmg,
        team: team,
        kind: kind || "arrow",
        speed: origin === "base" ? COMBAT.projectileSpeedBase : COMBAT.projectileSpeed,
        life: COMBAT.projectileLifeTime,
        angle: 0,
        dead: false,
    });
    if (state.projectiles.length > MAX_PROJECTILES) state.projectiles.shift();
}

function applyDamage(state, target, dmg, sourceTeam, pending) {
    if (!target) return;
    if (target.entityType === "cart") {
        if (target.dead) return;
        target.hp -= dmg;
        target.hitFlash = 0.18;
        if (target.hp <= 0) {
            target.hp = 0;
            target.dead = true;
            addEffect(state, "explode", target.x, target.y, {
                color: "#ffd76a",
                size: 30,
                duration: 0.7,
            });
            const reward = Math.max(1, Math.round(target.reward || 12));
            if (sourceTeam === "player") {
                state.gold = Math.min(MAX_GOLD, state.gold + reward);
                state.stats.goldEarned += reward;
                addFloater(state, "补给 +" + reward, target.x, target.y - 30, "#ffd76a");
            } else if (sourceTeam === "enemy") {
                state.ai.gold = Math.min(MAX_GOLD, state.ai.gold + reward);
            }
            if (pending && pending.sfx) pending.sfx.push("complete");
        }
        return;
    }
    if (target.entityType === "base") {
        if (target.hp <= 0) return;
        target.hp = Math.max(0, target.hp - dmg);
        if (target.team === "player" && dmg >= target.maxHp * 0.08) {
            const now = state.time || 0;
            if (now - (target.lastAlertAt || -99) > 6) {
                target.lastAlertAt = now;
                pushAlert(state, {
                    kind: "castle",
                    title: "城堡受击",
                    text: "敌方攻势压上，检查防线与英雄位置",
                });
            }
        }
        if (target.hp <= 0) {
            addEffect(state, "explode", target.x, target.y, {
                color: "#ffbb55",
                size: 56,
                duration: 0.9,
            });
            pending.sfx.push("baseDown");
            if (sourceTeam === "player") grantHeroXpNear(state, target, COMBAT.heroXpBaseDestroy);
        }
        return;
    }
    if (target.entityType === "building") {
        if (target.dead) return;
        target.hp -= dmg;
        target.hitFlash = 0.18;
        if (target.hp <= 0) {
            target.hp = 0;
            target.dead = true;
            addEffect(state, "rubble", target.x, target.y, {
                color: target.race.palette.dark,
                size: 22,
                duration: 0.8,
            });
            if (sourceTeam === "player") {
                state.stats.razed += 1;
                grantHeroXpNear(state, target, COMBAT.heroXpBuildingRaze);
            }
        }
        return;
    }
    if (target.dead) return;
    target.hp -= dmg;
    target.hitFlash = 0.16;
    if (target.hp <= 0) {
        target.hp = 0;
        target.dead = true;
        addEffect(state, "death", target.x, target.y, {
            color: target.palette.dark,
            size: target.radius + 8,
            duration: 0.55,
        });
        if (sourceTeam === "player") {
            state.stats.kills += 1;
            grantHeroXpNear(state, target, COMBAT.heroXpKillBase + (target.radius || 8) * COMBAT.heroXpKillRadiusFactor);
        } else if (sourceTeam === "enemy") {
            state.stats.losses += 1;
        }
    }
}

function findHeroUnit(state) {
    for (let i = 0; i < state.units.length; i += 1) {
        const unit = state.units[i];
        if (unit.isHero && !unit.dead) return unit;
    }
    return null;
}

function grantHeroXpNear(state, target, amount) {
    if (!state.heroState || !state.heroState.alive) return;
    const hero = findHeroUnit(state);
    if (!hero) return;
    const dx = hero.x - target.x;
    const dy = hero.y - target.y;
    if (dx * dx + dy * dy > COMBAT.heroXpRadius * COMBAT.heroXpRadius) return;
    grantHeroXp(state, amount);
}

function grantHeroXp(state, amount) {
    const status = state.heroState;
    if (!status) return;
    if (status.level >= status.maxLevel) return;
    status.xp += amount;
    let leveled = false;
    while (status.xp >= status.xpNext && status.level < status.maxLevel) {
        status.xp -= status.xpNext;
        status.level += 1;
        leveled = true;
        status.xpNext = Math.round(status.xpNext * COMBAT.heroXpLevelGrowth + status.xpStep);
        const hero = findHeroUnit(state);
        if (hero) {
            const oldMax = hero.maxHp;
            hero.maxHp = Math.round(hero.baseHp * (1 + status.hpPerLevel * (status.level - 1)));
            hero.hp = Math.min(
                hero.maxHp,
                hero.hp +
                    Math.max(COMBAT.heroLevelHpRecoverMin, hero.maxHp - oldMax) +
                    hero.maxHp * COMBAT.heroLevelHpRecoverFrac
            );
            hero.dmg = Math.round(hero.baseDmg * (1 + status.dmgPerLevel * (status.level - 1)));
            hero.heroLevel = status.level;
            addEffect(state, "upgrade", hero.x, hero.y, {
                color: status.color,
                size: 30,
                duration: 0.9,
            });
            addFloater(state, "英雄升级 Lv." + status.level, hero.x, hero.y - 54, "#ffe6a0");
        }
    }
    if (leveled && status.level >= status.maxLevel) {
        status.xp = 0;
        status.xpNext = 1;
    }
}

function targetEdgeDistance(unit, target) {
    const dx = target.x - unit.x;
    const dy = target.y - unit.y;
    const radius =
        target.entityType === "base" ? 38 : target.entityType === "building" ? 18 : target.radius;
    return Math.sqrt(dx * dx + dy * dy) - radius;
}

/**
 * 目标选择：
 * 1) 攻击范围内的敌方单位优先；
 * 2) 攻击范围内的敌方建筑；
 * 3) 较远一些的敌方建筑（会离开主路去拆建筑，血量与阵型因此有意义）；
 * 4) 攻击范围内的敌方城堡。
 */
function findCartNear(state, unit) {
    const carts = state.carts;
    if (!carts || !carts.length) return null;
    let best = null;
    let bestDist = unit.range + 8;
    for (let i = 0; i < carts.length; i += 1) {
        const cart = carts[i];
        if (cart.dead) continue;
        const dx = cart.x - unit.x;
        const dy = cart.y - unit.y;
        const dist = Math.sqrt(dx * dx + dy * dy) - (cart.radius || 16);
        if (dist <= bestDist) {
            bestDist = dist;
            best = cart;
        }
    }
    return best;
}

function findTargetForUnit(state, unit) {
    let best = null;
    let bestDist = Infinity;
    const units = state.units;
    for (let i = 0; i < units.length; i += 1) {
        const other = units[i];
        if (other.dead || other.team === unit.team) continue;
        if (other.air && !unit.canAttackAir) continue;
        const dist = targetEdgeDistance(unit, other);
        if (dist <= unit.range && dist < bestDist) {
            bestDist = dist;
            best = other;
        }
    }
    if (best) return best;
    const buildings = state.buildings;
    for (let i = 0; i < buildings.length; i += 1) {
        const building = buildings[i];
        if (building.dead || building.team === unit.team) continue;
        const dist = targetEdgeDistance(unit, building);
        if (dist <= unit.range && dist < bestDist) {
            bestDist = dist;
            best = building;
        }
    }
    if (best) return best;
    const base = unit.team === "player" ? state.enemyBase : state.playerBase;
    if (base && base.hp > 0 && targetEdgeDistance(unit, base) <= unit.range) return base;
    const aggroRange = unit.range + COMBAT.aggroPadding;
    for (let i = 0; i < buildings.length; i += 1) {
        const building = buildings[i];
        if (building.dead || building.team === unit.team) continue;
        if (building.complete === false) continue;
        const dist = targetEdgeDistance(unit, building);
        if (dist <= aggroRange && dist < bestDist) {
            bestDist = dist;
            best = building;
        }
    }
    if (best) return best;
    // 敌方建筑已被推平：小兵必须继续冲向基地，
    // 否则基地超出仇恨范围时会无目标前进，一路走到地图尽头堆住。
    if (base && base.hp > 0) {
        let enemyBuildingLeft = false;
        for (let i = 0; i < buildings.length; i += 1) {
            const building = buildings[i];
            if (building.dead || building.team === unit.team) continue;
            enemyBuildingLeft = true;
            break;
        }
        if (!enemyBuildingLeft) return base;
    }
    return null;
}

function findNearestEnemyUnit(state, team, x, y, range, allowAir) {
    let best = null;
    let bestDist = range;
    const canHitAir = allowAir !== false;
    const units = state.units;
    for (let i = 0; i < units.length; i += 1) {
        const unit = units[i];
        if (unit.dead || unit.team === team) continue;
        if (unit.air && !canHitAir) continue;
        const dx = unit.x - x;
        const dy = unit.y - y;
        const dist = Math.sqrt(dx * dx + dy * dy) - unit.radius;
        if (dist <= range && dist < bestDist) {
            bestDist = dist;
            best = unit;
        }
    }
    return best;
}

/**
 * 出兵落点：单兵线直接回线；双兵线时靠近哪条路就走哪条，
 * 兵营落在两路之间的中央带时轮到哪路就走哪路，避免只能单路推进。
 */
function pickSpawnLaneY(state, worldY, seed) {
    const lanes = getLanes(state.map);
    if (lanes.length <= 1) return lanes[0].y;
    let near = lanes[0];
    let best = Math.abs(lanes[0].y - worldY);
    for (let i = 1; i < lanes.length; i += 1) {
        const distance = Math.abs(lanes[i].y - worldY);
        if (distance < best) {
            best = distance;
            near = lanes[i];
        }
    }
    if (best > 30) {
        for (let i = 0; i < lanes.length; i += 1) {
            if (lanes[i] === near) continue;
            if (seed % 2 === 1) return lanes[i].y;
            break;
        }
    }
    return near.y;
}

function spawnUnit(state, building) {
    if (state.units.length >= MAX_UNITS) return;
    const spawn = building.card.spawn;
    if (!spawn) return;
    const race = building.team === "player" ? state.race : state.enemyRace;
    const def = race.units[spawn.unit];
    if (!def) return;
    const diff = state.diff;
    const mods = state.playerMods || emptyModifiers();
    const eliteMul = building.team === "enemy" && hasMechanic(state, "elite") ? COMBAT.mechanicEliteMul : 1;
    const hpMul = building.team === "enemy" ? diff.hpMul * eliteMul : mods.unitHpMul;
    const dmgMul = building.team === "enemy" ? diff.dmgMul * eliteMul : mods.unitDmgMul;
    const dir = building.team === "player" ? 1 : -1;
    const laneY = pickSpawnLaneY(state, building.y, state.seq + building.gx);
    const unit = {
        entityType: "unit",
        id: state.seq,
        team: building.team,
        raceId: race.id,
        typeId: spawn.unit,
        name: def.name,
        art: def.art,
        palette: race.palette,
        x: building.x + dir * 10,
        y: building.y,
        targetY: laneY + (def.air ? -30 : 0) + rand(-11, 11),
        dir: dir,
        hp: def.hp * hpMul,
        maxHp: def.hp * hpMul,
        dmg: def.dmg * dmgMul,
        range: def.range,
        atkInterval: def.atkInterval,
        atkTimer: rand(0, 0.25),
        speed: def.speed,
        radius: def.radius,
        air: !!def.air,
        ranged: !!def.ranged,
        canAttackAir: def.canAttackAir != null ? !!def.canAttackAir : !!def.ranged,
        projectile: def.projectile || "arrow",
        hasteMul: 1,
        slowMul: 1,
        slowTimer: 0,
        swing: 0,
        hitFlash: 0,
        lifesteal: def.lifesteal || 0,
        siegeMul: def.siegeMul || 1,
        chain: def.chain || null,
        summonOnKill: def.summonOnKill || null,
        buffTimer: 0,
        buffDmgMul: 1,
        buffHasteMul: 1,
        bob: Math.random() * Math.PI * 2,
        dead: false,
    };
    state.seq += 1;
    state.units.push(unit);
    if (building.team === "player") state.stats.trained += 1;
    building.spawnFlash = 0.3;
    addEffect(state, "spawn", unit.x, unit.y, {
        color: race.palette.primary,
        size: 12,
        duration: 0.4,
    });
}

/** 在指定位置召唤单位（法术、击杀召唤共用）。 */
function summonUnit(state, team, race, unitId, x, y, mul) {
    if (state.units.length >= MAX_UNITS) return null;
    const def = race.units[unitId];
    if (!def) return null;
    const hpMul = mul && mul.hpMul ? mul.hpMul : 1;
    const dmgMul = mul && mul.dmgMul ? mul.dmgMul : 1;
    const laneY = getNearestLane(state.map, y).y;
    const unit = {
        entityType: "unit",
        id: state.seq,
        team: team,
        raceId: race.id,
        typeId: unitId,
        name: def.name,
        art: def.art,
        palette: race.palette,
        x: clamp(x, 20, state.map.world.width - 20),
        y: clamp(y, 26, state.map.world.height - 26),
        targetY: laneY + rand(-11, 11),
        dir: team === "player" ? 1 : -1,
        hp: def.hp * hpMul,
        maxHp: def.hp * hpMul,
        dmg: def.dmg * dmgMul,
        range: def.range,
        atkInterval: def.atkInterval,
        atkTimer: rand(0, 0.2),
        speed: def.speed,
        radius: def.radius,
        air: !!def.air,
        ranged: !!def.ranged,
        canAttackAir: def.canAttackAir != null ? !!def.canAttackAir : !!def.ranged,
        projectile: def.projectile || "arrow",
        hasteMul: 1,
        slowMul: 1,
        slowTimer: 0,
        swing: 0,
        hitFlash: 0,
        lifesteal: def.lifesteal || 0,
        siegeMul: def.siegeMul || 1,
        chain: def.chain || null,
        summonOnKill: def.summonOnKill || null,
        buffTimer: 0,
        buffDmgMul: 1,
        buffHasteMul: 1,
        bob: Math.random() * Math.PI * 2,
        dead: false,
    };
    state.seq += 1;
    state.units.push(unit);
    addEffect(state, "spawn", unit.x, unit.y, {
        color: race.palette.primary,
        size: 12,
        duration: 0.4,
    });
    return unit;
}

function summonAround(state, source, def, x, y) {
    if (!def || !def.unit) return;
    const race = source.team === "player" ? state.race : state.enemyRace;
    const count = Math.max(1, Math.round(def.count || 1));
    for (let i = 0; i < count; i += 1) {
        summonUnit(state, source.team, race, def.unit, x + rand(-14, 14), y + rand(-14, 14), def);
    }
    addEffect(state, "spawn", x, y, {
        color: "#c86bff",
        size: 18,
        duration: 0.45,
    });
}

function fireChainLightning(state, unit, firstTarget, baseDmg, pending) {
    const chain = unit.chain || {};
    const range = chain.range || 100;
    const mul = chain.dmgMul || 0.6;
    const targets = Math.max(1, Math.round(chain.targets || 2));
    const hit = [firstTarget];
    let fromX = firstTarget.x;
    let fromY = firstTarget.y;
    let hits = 0;
    for (let pass = 0; pass < targets; pass += 1) {
        let best = null;
        let bestDist = range;
        for (let i = 0; i < state.units.length; i += 1) {
            const other = state.units[i];
            if (other.dead || other.team === unit.team) continue;
            if (hit.indexOf(other) >= 0) continue;
            const dx = other.x - fromX;
            const dy = other.y - fromY;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < bestDist) {
                bestDist = dist;
                best = other;
            }
        }
        if (!best) break;
        hit.push(best);
        applyDamage(state, best, baseDmg * mul, unit.team, pending);
        addEffect(state, "impact", best.x, best.y, {
            color: "#bfe6ff",
            size: 13,
            duration: 0.28,
        });
        fromX = best.x;
        fromY = best.y;
        hits += 1;
    }
    if (hits > 0) {
        addEffect(state, "shockwave", unit.x, unit.y, {
            color: "#9fd8ff",
            size: 24,
            duration: 0.3,
        });
        addFloater(state, "闪电链", unit.x, unit.y - 30, "#bfe6ff");
    }
}

/** 战场法术：一次性消耗，不占地格。 */
function castBattleSpell(state, card, x, y, pending) {
    const spell = card.spell;
    if (!spell) return { ok: false, reason: "这张卡没有可释放的法术" };
    // 法术升星：powerMul 提升伤害、召唤数量与增益强度。
    const starInfo = state.cardStarBonus ? state.cardStarBonus[card.id] : null;
    const powerMul = starInfo && starInfo.powerMul ? starInfo.powerMul : 1;
    if (spell.type === "summon") {
        const race = state.race;
        const count = Math.max(1, Math.round((spell.count || 3) * powerMul));
        const radius = spell.radius || 50;
        let spawned = 0;
        for (let i = 0; i < count; i += 1) {
            const angle = (Math.PI * 2 * i) / count;
            const px = x + Math.cos(angle) * radius * 0.6;
            const py = y + Math.sin(angle) * radius * 0.6;
            if (summonUnit(state, "player", race, spell.unit, px, py, null)) spawned += 1;
        }
        addEffect(state, "spawn", x, y, {
            color: "#b48cff",
            size: 34,
            duration: 0.6,
        });
        addFloater(state, "召唤 " + spawned, x, y - 32, "#c9a6ff");
        pending.sfx.push(spawned > 0 ? "complete" : "error");
        return { ok: spawned > 0, reason: spawned > 0 ? "" : "人口已满，无法召唤" };
    }
    if (spell.type === "bloodlust") {
        const radius = spell.radius || 90;
        const duration = spell.duration || 8;
        const hasteMul = spell.hasteMul || 0.8;
        const dmgMul = (spell.dmgMul || 1.25) * powerMul;
        let hit = 0;
        for (let i = 0; i < state.units.length; i += 1) {
            const unit = state.units[i];
            if (unit.dead || unit.team !== "player") continue;
            const dx = unit.x - x;
            const dy = unit.y - y;
            if (dx * dx + dy * dy > radius * radius) continue;
            unit.buffTimer = duration;
            unit.buffDmgMul = dmgMul;
            unit.buffHasteMul = hasteMul;
            addEffect(state, "aura", unit.x, unit.y, {
                color: "#ff9a5a",
                size: 18,
                duration: 0.5,
            });
            hit += 1;
        }
        addEffect(state, "aura", x, y, {
            color: "#ff7a3a",
            size: radius,
            duration: 0.9,
        });
        if (hit === 0) {
            addFloater(state, "附近没有友军", x, y - 30, "#c9bda6");
            pending.sfx.push("error");
            return { ok: false, reason: "这里没有可强化的友军部队" };
        }
        addFloater(state, "嗜血 ×" + hit, x, y - 32, "#ffb07a");
        pending.sfx.push("complete");
        return { ok: true };
    }
    const waves = Math.max(1, Math.round(spell.waves || 3));
    state.spells.push({
        kind: "blizzard",
        x: x,
        y: y,
        radius: spell.radius || 110,
        dmg: (spell.dmgPerWave || 26) * powerMul,
        waves: waves,
        interval: spell.waveInterval || 0.6,
        timer: 0,
        done: 0,
        slowMul: spell.slowMul || 0.6,
        slowDuration: spell.slowDuration || 1.5,
    });
    addEffect(state, "shockwave", x, y, {
        color: "#9fd8ff",
        size: spell.radius || 110,
        duration: 0.5,
    });
    addFloater(state, "暴风雪", x, y - 34, "#bfe6ff");
    pending.sfx.push("shot");
    return { ok: true };
}

/** 暴风雪分波推进：每波伤害并减速范围内敌军。 */
function updateSpells(state, dt, pending) {
    if (!state.spells || !state.spells.length) return;
    for (let i = state.spells.length - 1; i >= 0; i -= 1) {
        const spell = state.spells[i];
        spell.timer -= dt;
        if (spell.timer > 0) continue;
        if (spell.done >= spell.waves) {
            state.spells.splice(i, 1);
            continue;
        }
        spell.done += 1;
        spell.timer = spell.interval;
        addEffect(state, "shockwave", spell.x, spell.y, {
            color: "#bfe6ff",
            size: spell.radius * (0.7 + spell.done * 0.12),
            duration: 0.4,
        });
        for (let u = 0; u < state.units.length; u += 1) {
            const unit = state.units[u];
            if (unit.dead || unit.team === "player") continue;
            const dx = unit.x - spell.x;
            const dy = unit.y - spell.y;
            if (dx * dx + dy * dy > spell.radius * spell.radius) continue;
            applyDamage(state, unit, spell.dmg, "player", pending);
            unit.slowTimer = Math.max(unit.slowTimer || 0, spell.slowDuration);
            unit.slowMul = Math.min(unit.slowMul, spell.slowMul);
        }
    }
}

function attackWithUnit(state, unit, target, pending) {
    if (!target) return;
    const buffDmg = unit.buffTimer > 0 ? unit.buffDmgMul || 1 : 1;
    const siege = target.entityType === "building" || target.entityType === "base" ? unit.siegeMul || 1 : 1;
    const dmg = unit.dmg * buffDmg * siege;
    const wasHp = Math.max(0, target.hp || 0);
    const wasDead = !!target.dead;
    if (unit.ranged) {
        spawnProjectile(state, unit, target, dmg, unit.team, unit.projectile, "unit");
        pending.sfx.push("shot");
    } else {
        applyDamage(state, target, dmg, unit.team, pending);
        if (unit.team === "enemy" && hasMechanic(state, "frostbite") && target.entityType === "unit") {
            target.slowTimer = Math.max(target.slowTimer || 0, COMBAT.frostbiteSlowDuration);
            addEffect(state, "impact", target.x, target.y, {
                color: "#8fe8ff",
                size: 8,
                duration: 0.3,
            });
        }
        addEffect(state, "slash", target.x, target.y, {
            color: unit.palette.accent,
            dir: unit.dir,
            size: 10,
            duration: 0.24,
        });
        pending.sfx.push("hit");
        // 近战吸血：按本次真正打掉的生命回复。
        if (unit.lifesteal > 0) {
            const dealt = Math.max(0, wasHp - Math.max(0, target.hp || 0));
            if (dealt > 0) {
                const heal = Math.max(1, Math.round(dealt * unit.lifesteal));
                unit.hp = Math.min(unit.maxHp, unit.hp + heal);
                addFloater(state, "+" + heal, unit.x, unit.y - 24, "#ff9fb0");
            }
        }
    }
    // 击杀后续：召唤弱一级的小吸血鬼。
    if (unit.summonOnKill && !wasDead && (target.dead || (target.hp || 0) <= 0)) {
        summonAround(state, unit, unit.summonOnKill, target.x, target.y);
    }
    // 萨满普攻概率触发闪电链。
    if (unit.chain && Math.random() < (unit.chain.chance || 0)) {
        fireChainLightning(state, unit, target, dmg, pending);
    }
}

function updateEconomy(state, dt) {
    const mods = state.playerMods || emptyModifiers();
    let playerIncome = (state.baseIncomePerSec || ECONOMY.baseIncomePerSec) * mods.incomeMul;
    let enemyIncome = (state.baseIncomePerSec || ECONOMY.baseIncomePerSec) * state.diff.incomeMul;
    if (hasMechanic(state, "bounty")) enemyIncome *= COMBAT.mechanicBountyMul;
    const buildings = state.buildings;
    for (let i = 0; i < buildings.length; i += 1) {
        const building = buildings[i];
        if (building.dead || !building.complete || building.card.kind !== "income") continue;
        const income = (building.card.incomePerSec || 0) * (building.pow || 1);
        if (building.team === "player") playerIncome += income * mods.incomeMul;
        else enemyIncome += income * state.diff.incomeMul;
        building.incomeTimer -= dt;
        if (building.incomeTimer <= 0) {
            building.incomeTimer = COMBAT.incomeFloaterInterval;
            if (building.team === "player") {
                addFloater(
                    state,
                    "+" + Math.max(1, Math.round(income * 4)),
                    building.x,
                    building.y - 30,
                    "#ffd76a"
                );
            }
        }
    }
    state.gold = Math.min(MAX_GOLD, state.gold + playerIncome * dt);
    state.stats.goldEarned += playerIncome * dt;
    state.ai.gold = Math.min(MAX_GOLD, state.ai.gold + enemyIncome * dt);
}

function updateHand(state, dt) {
    for (let i = 0; i < state.hand.length; i += 1) {
        const slot = state.hand[i];
        if (slot.cardId) continue;
        slot.refill -= dt;
        if (slot.refill > 0) continue;
        let cardId = state.deckQueue.shift();
        if (!cardId) {
            const cards = state.playerCards && state.playerCards.length ? state.playerCards : state.race.cards;
            if (!cards.length) continue;
            cardId = cards[Math.floor(Math.random() * cards.length)].id;
        }
        slot.cardId = cardId;
        slot.uid = nextUid("c");
        slot.refill = 0;
    }
}

function updateBuildings(state, dt, pending) {
    const buildings = state.buildings;
    for (let i = 0; i < buildings.length; i += 1) {
        const building = buildings[i];
        if (building.dead) continue;
        building.flash = Math.max(0, building.flash - dt);
        building.hitFlash = Math.max(0, building.hitFlash - dt);
        building.spawnFlash = Math.max(0, building.spawnFlash - dt);
        if (!building.complete) {
            building.buildElapsed += dt;
            if (building.buildElapsed >= building.buildTime) {
                building.complete = true;
                building.buildElapsed = building.buildTime;
                if (building.card.spawn) {
                    // 首个士兵的等待时间也记下来，底部进度条从 0 开始爬。
                    const first = Math.min(1.4, building.card.spawn.interval * 0.3);
                    building.spawnTimer = first;
                    building.spawnInterval = first;
                } else {
                    building.spawnTimer = 0;
                    building.spawnInterval = 0;
                }
                building.attackTimer = 0;
                building.incomeTimer = 0;
                addEffect(state, "complete", building.x, building.y, {
                    color: building.race.palette.accent,
                    size: 20,
                    duration: 0.7,
                });
                if (building.team === "player") {
                    addFloater(state, "建成", building.x, building.y - 34, "#9fe8a0");
                    pending.sfx.push("complete");
                }
            }
            continue;
        }
        if (building.card.kind === "producer" && building.card.spawn) {
            building.spawnTimer -= dt;
            if (building.spawnTimer <= 0) {
                spawnUnit(state, building);
                const mods = state.playerMods || emptyModifiers();
                let interval = building.card.spawn.interval / (building.pow || 1);
                if (building.team === "player") interval /= mods.spawnRateMul;
                else if (hasMechanic(state, "swarm")) interval *= COMBAT.mechanicSwarmMul;
                building.spawnInterval = Math.max(1, interval);
                building.spawnTimer = building.spawnInterval;
            }
        } else if (building.card.kind === "tower" && building.card.attack) {
            const attack = building.card.attack;
            building.attackTimer -= dt;
            if (building.attackTimer <= 0) {
                const target = findNearestEnemyUnit(
                    state,
                    building.team,
                    building.x,
                    building.y,
                    attack.range,
                    attack.canAttackAir !== false
                );
                if (target) {
                    const mods = state.playerMods || emptyModifiers();
                    const dmg =
                        attack.dmg *
                        (building.pow || 1) *
                        (building.team === "enemy" ? state.diff.dmgMul : mods.towerDmgMul);
                    spawnProjectile(
                        state,
                        building,
                        target,
                        dmg,
                        building.team,
                        attack.projectile || "arrow",
                        "tower"
                    );
                    building.attackTimer = attack.interval;
                    building.flash = 0.16;
                    pending.sfx.push("shot");
                } else {
                    building.attackTimer = 0;
                }
            }
        }
    }
}

function updateAuras(state, dt) {
    const units = state.units;
    for (let i = 0; i < units.length; i += 1) {
        units[i].hasteMul = 1;
        units[i].slowMul = 1;
    }
    const buildings = state.buildings;
    for (let i = 0; i < buildings.length; i += 1) {
        const building = buildings[i];
        if (building.dead || !building.complete) continue;
        const aura = building.card.aura;
        if (!aura) continue;
        building.auraPulse += dt;
        // 间歇型光环（如巫医帐篷）只在治疗脉冲时闪一次，不做常规闪烁。
        const visualPeriod = aura.pulseInterval > 0 ? 1000 : 1.5;
        if (building.auraPulse > visualPeriod) {
            building.auraPulse = 0;
            const color = aura.type === "heal" ? "#8ff0a8" : aura.type === "haste" ? "#ffb066" : "#8fe8ff";
            addEffect(state, "aura", building.x, building.y, {
                color: color,
                size: aura.radius,
                duration: 0.8,
            });
        }
        if (aura.type === "heal") {
            const pulseInterval = aura.pulseInterval || 0;
            // 间歇治疗（巫医帐篷）：攒满间隔才回复一次，与持续治疗区分。
            if (pulseInterval > 0) {
                building.healPulse = (building.healPulse || 0) + dt;
                if (building.healPulse < pulseInterval) continue;
                building.healPulse = 0;
                building.auraPulse = visualPeriod + 1;
            }
            const heal =
                pulseInterval > 0
                    ? Math.round(aura.pulseHeal || 26)
                    : (aura.healPerSec || 8) * (building.pow || 1) * dt;
            // 只治疗同阵营：用临时交换过滤的方式不可取，这里逐个判断阵营。
            const friends = state.units;
            for (let u = 0; u < friends.length; u += 1) {
                const unit = friends[u];
                if (unit.dead || unit.team !== building.team || unit.hp >= unit.maxHp) continue;
                const dx = unit.x - building.x;
                const dy = unit.y - building.y;
                if (dx * dx + dy * dy <= aura.radius * aura.radius) {
                    unit.hp = Math.min(unit.maxHp, unit.hp + heal);
                }
            }
            const friendsB = state.buildings;
            for (let b = 0; b < friendsB.length; b += 1) {
                const target = friendsB[b];
                if (target.dead || target.team !== building.team || target.hp >= target.maxHp) continue;
                const dx = target.x - building.x;
                const dy = target.y - building.y;
                if (dx * dx + dy * dy <= aura.radius * aura.radius) {
                    target.hp = Math.min(target.maxHp, target.hp + heal);
                }
            }
            const base = building.team === "player" ? state.playerBase : state.enemyBase;
            if (base && base.hp < base.maxHp) {
                const dx = base.x - building.x;
                const dy = base.y - building.y;
                if (dx * dx + dy * dy <= (aura.radius + COMBAT.auraBasePadding) * (aura.radius + COMBAT.auraBasePadding)) {
                    base.hp = Math.min(base.maxHp, base.hp + heal);
                }
            }
        } else if (aura.type === "haste") {
            for (let u = 0; u < units.length; u += 1) {
                const unit = units[u];
                if (unit.dead || unit.team !== building.team) continue;
                const dx = unit.x - building.x;
                const dy = unit.y - building.y;
                if (dx * dx + dy * dy <= aura.radius * aura.radius) {
                    unit.hasteMul = Math.min(unit.hasteMul, aura.multiplier || 0.75);
                }
            }
        } else if (aura.type === "frost") {
            for (let u = 0; u < units.length; u += 1) {
                const unit = units[u];
                if (unit.dead || unit.team === building.team) continue;
                const dx = unit.x - building.x;
                const dy = unit.y - building.y;
                if (dx * dx + dy * dy <= aura.radius * aura.radius) {
                    unit.slowMul = Math.min(unit.slowMul, aura.multiplier || 0.65);
                }
            }
        }
    }
}

/** 同队单位轻量推挤：避免所有小兵重叠堆成一坨，只改纵向位置。 */
function applyUnitSpacing(state, dt) {
    const units = state.units;
    for (let i = 0; i < units.length; i += 1) {
        const a = units[i];
        if (a.dead || a.isHero) continue;
        let push = 0;
        for (let j = 0; j < units.length; j += 1) {
            if (j === i) continue;
            const b = units[j];
            if (b.dead || b.isHero || b.team !== a.team) continue;
            const dx = b.x - a.x;
            if (dx > 15 || dx < -15) continue;
            const dy = b.y - a.y;
            if (dy > 15 || dy < -15) continue;
            const d2 = dx * dx + dy * dy;
            if (d2 > 225 || d2 < 0.01) continue;
            const d = Math.sqrt(d2);
            const side = dy === 0 ? (i % 2 === 0 ? 1 : -1) : dy > 0 ? -1 : 1;
            push += side * ((15 - d) / 15);
        }
        if (push !== 0) {
            a.y += clamp(push, -1, 1) * 26 * dt;
            a.y = clamp(a.y, 26, state.map.world.height - 26);
        }
    }
}

function updateUnits(state, dt, pending) {
    const units = state.units;
    for (let i = 0; i < units.length; i += 1) {
        const unit = units[i];
        if (unit.dead) continue;
        if (unit.isHero) continue;
        unit.swing = Math.max(0, unit.swing - dt);
        unit.hitFlash = Math.max(0, unit.hitFlash - dt);
        unit.atkTimer = Math.max(0, unit.atkTimer - dt);
        if (unit.buffTimer > 0) {
            unit.buffTimer = Math.max(0, unit.buffTimer - dt);
            if (unit.buffTimer <= 0) {
                unit.buffDmgMul = 1;
                unit.buffHasteMul = 1;
            }
        }
        if (unit.slowTimer > 0) {
            unit.slowTimer = Math.max(0, unit.slowTimer - dt);
            unit.slowMul = Math.min(unit.slowMul, COMBAT.slowMultiplier);
        } else {
            unit.slowMul = 1;
        }
        unit.terrainMul = isWaterAt(state.map, unit.x, unit.y) ? COMBAT.terrainWaterSlow : 1;
        let target = findTargetForUnit(state, unit);
        if (!target) target = findCartNear(state, unit);
        if (target) {
            const dx = target.x - unit.x;
            const dy = target.y - unit.y;
            if (Math.abs(dx) > 1) unit.dir = dx > 0 ? 1 : -1;
            if (targetEdgeDistance(unit, target) <= unit.range + 0.5) {
                if (unit.atkTimer <= 0) {
                    attackWithUnit(state, unit, target, pending);
                    unit.atkTimer = Math.max(
                        COMBAT.minimumAttackInterval,
                        unit.atkInterval * unit.hasteMul * (unit.buffTimer > 0 ? unit.buffHasteMul || 1 : 1)
                    );
                    unit.swing = 0.2;
                }
                continue;
            }
            const distance = Math.max(0.001, Math.sqrt(dx * dx + dy * dy));
            const step = unit.speed * unit.slowMul * (unit.terrainMul || 1) * dt;
            const laneGap = unit.targetY - unit.y;
            // 沿兵线推进：离目标还远时先锁在自家车道上，只有接近目标才斜插过去，
            // 否则两路单位会直线抄近路、挤到道路边缘。
            if (Math.abs(dx) > 96 && Math.abs(laneGap) > 2) {
                unit.x += (dx > 0 ? 1 : -1) * step;
                unit.y += clamp(laneGap, -step * 0.9, step * 0.9);
            } else {
                unit.x += (dx / distance) * step;
                unit.y += (dy / distance) * step;
            }
            unit.y = clamp(unit.y, 26, state.map.world.height - 26);
            continue;
        }
        // 没有目标时才回到所属兵线；追击建筑时允许离开道路，避免与回线拉扯卡死。
        if (Math.abs(unit.y - unit.targetY) > 0.4) {
            unit.y += (unit.targetY - unit.y) * Math.min(1, dt * 4);
        }
        // 无目标时始终按阵营朝敌方推进，不能沿用上一次朝向：
        // 否则击杀身后的敌人后会掉头飞回自家城堡，堆在屏幕边缘。
        const advanceDir = unit.team === "player" ? 1 : -1;
        if (unit.dir !== advanceDir) unit.dir = advanceDir;
        unit.x += advanceDir * unit.speed * unit.slowMul * (unit.terrainMul || 1) * dt;
        if (unit.x < 18) unit.x = 18;
        if (unit.x > state.map.world.width - 18) unit.x = state.map.world.width - 18;
    }
    state.units = units.filter(function (unit) { return !unit.dead; });
    applyUnitSpacing(state, dt);
    state.stats.unitsAlive = state.units.length;
}

function findHeroTarget(state, hero) {
    let best = null;
    let bestDist = Infinity;
    const range = hero.range + HERO_AGGRO_PADDING;
    for (let i = 0; i < state.units.length; i += 1) {
        const other = state.units[i];
        if (other.dead || other.team === hero.team) continue;
        if (other.air && !hero.canAttackAir) continue;
        const dist = targetEdgeDistance(hero, other);
        if (dist <= range && dist < bestDist) {
            bestDist = dist;
            best = other;
        }
    }
    if (best) return best;
    for (let i = 0; i < state.buildings.length; i += 1) {
        const building = state.buildings[i];
        if (building.dead || building.team === hero.team) continue;
        const dist = targetEdgeDistance(hero, building);
        if (dist <= range && dist < bestDist) {
            bestDist = dist;
            best = building;
        }
    }
    if (best) return best;
    const base = state.enemyBase;
    if (base && base.hp > 0 && targetEdgeDistance(hero, base) <= range) return base;
    return null;
}

function spawnHero(state, pending) {
    const status = state.heroState;
    if (!status || status.alive) return;
    const hero = status.heroDef;
    if (!hero) return;
    const mods = state.playerMods || emptyModifiers();
    const laneY = getNearestLane(state.map, state.playerBase.y).y;
    const level = status.level || 1;
    const baseHp = Math.max(1, Math.round(hero.base.hp * mods.heroHpMul));
    const baseDmg = Math.max(1, Math.round(hero.base.dmg * mods.heroDmgMul));
    const maxHp = Math.round(baseHp * (1 + status.hpPerLevel * (level - 1)));
    const dmg = Math.round(baseDmg * (1 + status.dmgPerLevel * (level - 1)));
    const unit = {
        entityType: "hero",
        isHero: true,
        id: state.seq,
        team: "player",
        raceId: state.race.id,
        typeId: hero.id,
        name: status.name,
        art: status.art,
        palette: state.race.palette,
        color: status.color,
        scale: status.scale,
        heroLevel: level,
        baseHp: baseHp,
        baseDmg: baseDmg,
        x: state.playerBase.x + 56,
        y: laneY,
        targetY: laneY,
        dir: 1,
        hp: maxHp,
        maxHp: maxHp,
        dmg: dmg,
        range: hero.base.range,
        atkInterval: hero.base.atkInterval,
        atkTimer: 0.2,
        speed: hero.base.speed,
        radius: hero.base.radius,
        air: false,
        ranged: !!hero.base.ranged,
        canAttackAir: hero.base.canAttackAir != null ? !!hero.base.canAttackAir : !!hero.base.ranged,
        projectile: hero.base.projectile || "arrow",
        hasteMul: 1,
        slowMul: 1,
        slowTimer: 0,
        swing: 0,
        castPose: 0,
        hitFlash: 0,
        bob: Math.random() * Math.PI * 2,
        dead: false,
    };
    state.seq += 1;
    state.units.push(unit);
    status.alive = true;
    status.spawnTimer = 0;
    status.respawnTimer = 0;
    state.heroDeployed = true;
    status.hp = maxHp;
    status.maxHp = maxHp;
    addEffect(state, "spawn", unit.x, unit.y, {
        color: status.color,
        size: 26,
        duration: 0.7,
    });
    addFloater(state, "英雄登场", unit.x, unit.y - 56, "#ffe6a0");
    if (pending) pending.sfx.push("complete");
}

function updateHeroSystem(state, dt, pending) {
    const status = state.heroState;
    if (!status) return;
    for (let i = 0; i < status.skills.length; i += 1) {
        const skill = status.skills[i];
        if (skill.remaining > 0) skill.remaining = Math.max(0, skill.remaining - dt);
    }
    if (!status.alive) {
        if (status.spawnTimer > 0) {
            status.spawnTimer -= dt;
            if (status.spawnTimer <= 0) spawnHero(state, pending);
            return;
        }
        if (status.respawnTimer > 0) {
            status.respawnTimer -= dt;
            if (status.respawnTimer <= 0) spawnHero(state, pending);
        }
        return;
    }
    const hero = findHeroUnit(state);
    if (!hero) {
        status.alive = false;
        status.respawnTimer = status.respawnTotal;
        return;
    }
    hero.hitFlash = Math.max(0, hero.hitFlash - dt);
    hero.swing = Math.max(0, hero.swing - dt);
    hero.castPose = Math.max(0, (hero.castPose || 0) - dt);
    hero.atkTimer = Math.max(0, hero.atkTimer - dt);
    if (status.buffDmgTimer > 0) {
        status.buffDmgTimer = Math.max(0, status.buffDmgTimer - dt);
    } else {
        status.buffDmgBonus = 0;
    }
    if (status.buffSpeedTimer > 0) {
        status.buffSpeedTimer = Math.max(0, status.buffSpeedTimer - dt);
    } else {
        status.buffSpeedBonus = 0;
    }
    if (hero.slowTimer > 0) {
        hero.slowTimer = Math.max(0, hero.slowTimer - dt);
        hero.slowMul = Math.min(hero.slowMul || 1, COMBAT.slowMultiplier);
    }
    const input = state.heroInput || { x: 0, y: 0 };
    let mx = typeof input.x === "number" ? input.x : 0;
    let my = typeof input.y === "number" ? input.y : 0;
    const mag = Math.sqrt(mx * mx + my * my);
    if (mag > 1) {
        mx /= mag;
        my /= mag;
    }
    if (mag > 0.04) {
        const speed = hero.speed * (1 + status.buffSpeedBonus) * (hero.slowMul || 1);
        hero.x = clamp(hero.x + mx * speed * dt, 26, state.map.world.width - 26);
        hero.y = clamp(hero.y + my * speed * dt, 34, state.map.world.height - 34);
        if (Math.abs(mx) > 0.04) hero.dir = mx > 0 ? 1 : -1;
    }
    const target = findHeroTarget(state, hero);
    if (target) {
        if (target.x > hero.x + 1) hero.dir = 1;
        else if (target.x < hero.x - 1) hero.dir = -1;
        if (hero.atkTimer <= 0) {
            const baseDmg = hero.dmg;
            if (status.buffDmgBonus > 0) hero.dmg = Math.round(baseDmg * (1 + status.buffDmgBonus));
            attackWithUnit(state, hero, target, pending);
            hero.dmg = baseDmg;
            const haste = status.buffSpeedTimer > 0 ? COMBAT.heroBuffAttackFactor : 1;
            hero.atkTimer = Math.max(COMBAT.minimumAttackInterval, hero.atkInterval * haste);
            hero.swing = 0.2;
        }
    }
    status.hp = hero.hp;
    status.maxHp = hero.maxHp;
    status.level = hero.heroLevel;
    if (hero.hp <= 0 || hero.dead) {
        hero.dead = true;
        status.alive = false;
        status.respawnTimer = status.respawnTotal;
        state.heroInput = { x: 0, y: 0 };
        addEffect(state, "death", hero.x, hero.y, {
            color: status.color,
            size: hero.radius + 18,
            duration: 0.8,
        });
        addFloater(state, "英雄倒下", hero.x, hero.y - 54, "#ff9c74");
        pushAlert(state, {
            kind: "hero",
            title: "英雄阵亡",
            text: "他会自行复活，先稳住兵线",
        });
    }
}

// 英雄施法动作形象的展示时长（秒）。
const HERO_CAST_POSE_SECONDS = 0.6;

function castHeroSkill(state, hero, skill, pending) {
    hero.castPose = HERO_CAST_POSE_SECONDS;
    const def = skill.def || {};
    const levelMul = 1 + COMBAT.heroSkillLevelGrowth * ((skill.level || 1) - 1);
    if (def.type === "heal") {
        const heal = Math.max(12, Math.round(hero.dmg * (def.healMul || 2) * levelMul));
        const radius = def.radius || 160;
        hero.hp = Math.min(hero.maxHp, hero.hp + heal);
        for (let i = 0; i < state.units.length; i += 1) {
            const unit = state.units[i];
            if (unit.dead || unit.team !== "player") continue;
            const dx = unit.x - hero.x;
            const dy = unit.y - hero.y;
            if (dx * dx + dy * dy <= radius * radius) {
                unit.hp = Math.min(unit.maxHp, unit.hp + heal);
            }
        }
        for (let i = 0; i < state.buildings.length; i += 1) {
            const building = state.buildings[i];
            if (building.dead || building.team !== "player") continue;
            const dx = building.x - hero.x;
            const dy = building.y - hero.y;
            if (dx * dx + dy * dy <= radius * radius) {
                building.hp = Math.min(building.maxHp, building.hp + heal);
            }
        }
        const base = state.playerBase;
        if (base) {
            const dx = base.x - hero.x;
            const dy = base.y - hero.y;
            if (dx * dx + dy * dy <= (radius + 50) * (radius + 50)) {
                base.hp = Math.min(base.maxHp, base.hp + heal);
            }
        }
        addEffect(state, "healring", hero.x, hero.y, {
            color: "#8ff0a8",
            size: radius,
            duration: 0.9,
        });
        addFloater(state, "+" + heal, hero.x, hero.y - 58, "#9fe8a0");
        pending.sfx.push("complete");
        return;
    }
    if (def.type === "buff") {
        const status = state.heroState;
        status.buffDmgTimer = def.duration || 8;
        status.buffDmgBonus = def.dmgBonus || 0.3;
        status.buffSpeedTimer = def.duration || 8;
        status.buffSpeedBonus = def.speedBonus || 0.2;
        addEffect(state, "aura", hero.x, hero.y, {
            color: "#ffd76a",
            size: 46,
            duration: 0.9,
        });
        addFloater(state, "强化!", hero.x, hero.y - 58, "#ffe6a0");
        pending.sfx.push("complete");
        return;
    }
    const radius = def.radius || 140;
    const damage = Math.max(1, Math.round(hero.dmg * (def.damageMul || 1) * levelMul));
    let total = 0;
    for (let i = 0; i < state.units.length; i += 1) {
        const unit = state.units[i];
        if (unit.dead || unit.team === "player") continue;
        const dx = unit.x - hero.x;
        const dy = unit.y - hero.y;
        if (dx * dx + dy * dy > radius * radius) continue;
        applyDamage(state, unit, damage, "player", pending);
        total += damage;
        if (def.slowFactor) {
            unit.slowTimer = Math.max(unit.slowTimer || 0, def.slowDuration || 3);
        }
    }
    if (def.selfHealFrac && total > 0) {
        const heal = Math.round(total * def.selfHealFrac);
        hero.hp = Math.min(hero.maxHp, hero.hp + heal);
        addFloater(state, "+" + heal, hero.x, hero.y - 58, "#9fe8a0");
    }
    addEffect(state, "shockwave", hero.x, hero.y, {
        color: state.race.palette.accent || "#ffe6a0",
        size: radius,
        duration: 0.7,
    });
    addFloater(state, skill.name, hero.x, hero.y - 64, "#ffe6a0");
    pending.sfx.push("hit");
}

function pushAlert(state, alert) {
    if (!state) return;
    if (!state.alertQueue) state.alertQueue = [];
    state.alertQueue.push(alert);
}

/** 陨火落点：优先选我方单位最密集的区域，没有单位时退化为我方建筑。 */
function pickMeteorSpot(state) {
    const radius = COMBAT.meteorRadius;
    const candidates = [];
    for (let i = 0; i < state.units.length; i += 1) {
        const unit = state.units[i];
        if (!unit.dead && unit.team === "player") candidates.push(unit);
    }
    if (!candidates.length) {
        for (let i = 0; i < state.buildings.length; i += 1) {
            const building = state.buildings[i];
            if (!building.dead && building.team === "player") candidates.push(building);
        }
    }
    const world = state.map.world;
    if (!candidates.length) {
        return { x: clamp(state.playerBase.x - 40, 40, world.width - 40), y: state.playerBase.y };
    }
    let best = candidates[0];
    let bestScore = -1;
    const radiusSq = radius * radius;
    for (let i = 0; i < candidates.length; i += 1) {
        const point = candidates[i];
        let score = 0;
        for (let u = 0; u < state.units.length; u += 1) {
            const unit = state.units[u];
            if (unit.dead || unit.team !== "player") continue;
            const dx = unit.x - point.x;
            const dy = unit.y - point.y;
            if (dx * dx + dy * dy <= radiusSq) score += 1;
        }
        if (score > bestScore) {
            bestScore = score;
            best = point;
        }
    }
    return {
        x: clamp(best.x, 40, world.width - 40),
        y: clamp(best.y, 40, world.height - 40),
    };
}

function resolveMeteor(state, warn, pending) {
    const level = state.campaign ? state.campaign.level || 1 : 1;
    const dmg = COMBAT.meteorBaseDamage + level * COMBAT.meteorDamagePerLevel;
    const radius = warn.radius || COMBAT.meteorRadius;
    const radiusSq = radius * radius;
    const unitDmg = Math.max(1, Math.round(dmg * COMBAT.meteorUnitDamageScale));
    let hitCount = 0;
    for (let i = 0; i < state.units.length; i += 1) {
        const unit = state.units[i];
        if (unit.dead || unit.team !== "player") continue;
        const dx = unit.x - warn.x;
        const dy = unit.y - warn.y;
        if (dx * dx + dy * dy > radiusSq) continue;
        applyDamage(state, unit, unitDmg, "enemy", pending);
        hitCount += 1;
    }
    let nearest = null;
    let nearestDist = Infinity;
    for (let i = 0; i < state.buildings.length; i += 1) {
        const building = state.buildings[i];
        if (building.dead || building.team !== "player") continue;
        const dx = building.x - warn.x;
        const dy = building.y - warn.y;
        const dist = dx * dx + dy * dy;
        if (dist > radiusSq || dist >= nearestDist) continue;
        nearest = building;
        nearestDist = dist;
    }
    if (nearest) {
        applyDamage(state, nearest, dmg, "enemy", pending);
        hitCount += 1;
    }
    const base = state.playerBase;
    if (base && base.hp > 0) {
        const dx = base.x - warn.x;
        const dy = base.y - warn.y;
        if (dx * dx + dy * dy <= radiusSq) {
            applyDamage(state, base, dmg, "enemy", pending);
            hitCount += 1;
        }
    }
    addEffect(state, "meteor", warn.x, warn.y, {
        color: "#ff8a55",
        size: 38,
        duration: 0.8,
    });
    addFloater(
        state,
        "陨火 " + Math.round(dmg) + (hitCount > 1 ? " ×" + hitCount : ""),
        warn.x,
        warn.y - 36,
        "#ff9c74"
    );
    pending.sfx.push("baseDown");
}

function updateCampaignMechanics(state, dt, pending) {
    if (!state.campaign) return;
    updateReinforcement(state, dt, pending);
    updateSupplyCart(state, dt, pending);
    updateMeteorMechanic(state, dt, pending);
}

/** 敌方援军：预警后从敌后增援一波，给防守方留出撤退与反击窗口。 */
function updateReinforcement(state, dt, pending) {
    if (!hasMechanic(state, "reinforcement")) return;
    const camp = state.campaign;
    if (camp.reinforceWarn) {
        camp.reinforceWarn.timer -= dt;
        if (camp.reinforceWarn.timer > 0) return;
        const warn = camp.reinforceWarn;
        camp.reinforceWarn = null;
        spawnReinforcement(state, warn, pending);
        return;
    }
    camp.reinforceTimer = (camp.reinforceTimer == null ? COMBAT.reinforcementIntervalSec : camp.reinforceTimer) - dt;
    if (camp.reinforceTimer > 0) return;
    camp.reinforceTimer = Math.max(10, COMBAT.reinforcementIntervalSec);
    const lanes = getLanes(state.map);
    const lane = lanes[Math.floor(Math.random() * lanes.length)];
    const warnSec = Math.max(0, COMBAT.reinforcementWarnSec);
    const spotX = state.enemyBase.x - 96;
    camp.reinforceWarn = { x: spotX, y: lane.y, timer: warnSec, total: warnSec };
    addEffect(state, "aura", spotX, lane.y, { color: "#ff9c74", size: 24, duration: 0.6 });
    pushAlert(state, {
        kind: "reinforcement",
        title: "敌方援军接近",
        text: (lane.name || "前线") + " " + warnSec.toFixed(1) + " 秒后落地，提前布防",
    });
}

function spawnReinforcement(state, warn, pending) {
    if (state.units.length >= MAX_UNITS) return;
    const race = state.enemyRace;
    const ids = [];
    for (const id in race.units) {
        if (Object.prototype.hasOwnProperty.call(race.units, id)) ids.push(id);
    }
    if (!ids.length) return;
    const tier = Math.max(0, Math.floor((state.campaign.level || 1) / 5));
    const count = Math.min(8, COMBAT.reinforcementCount + tier);
    for (let i = 0; i < count; i += 1) {
        spawnUnit(state, {
            team: "enemy",
            gx: 0,
            x: warn.x + rand(-20, 20),
            y: warn.y,
            card: { spawn: { unit: ids[Math.floor(Math.random() * ids.length)] } },
        });
    }
    addFloater(state, "敌方援军", warn.x, warn.y - 40, "#ff9c74");
    if (pending && pending.sfx) pending.sfx.push("complete");
}

/** 中立补给车：双方都能打，摧毁方拿金币，超时自动离开。 */
function updateSupplyCart(state, dt, pending) {
    if (!state.carts) state.carts = [];
    const carts = state.carts;
    let alive = 0;
    for (let i = 0; i < carts.length; i += 1) {
        const cart = carts[i];
        if (cart.dead) continue;
        alive += 1;
        cart.life -= dt;
        cart.bob = (cart.bob || 0) + dt * 2.4;
        cart.hitFlash = Math.max(0, (cart.hitFlash || 0) - dt);
        if (cart.life <= 0) {
            cart.dead = true;
            addFloater(state, "补给车撤离", cart.x, cart.y - 26, "#c9b98a");
        }
    }
    if (!alive) state.carts = [];
    if (!hasMechanic(state, "supplyCart")) return;
    const camp = state.campaign;
    if (camp.cartTimer == null) camp.cartTimer = COMBAT.supplyCartIntervalSec * 0.5;
    camp.cartTimer -= dt;
    if (camp.cartTimer > 0) return;
    camp.cartTimer = Math.max(15, COMBAT.supplyCartIntervalSec);
    if (alive >= 2) return;
    const lanes = getLanes(state.map);
    const lane = lanes[Math.floor(Math.random() * lanes.length)];
    const cart = {
        entityType: "cart",
        id: state.seq,
        x: 560 + Math.random() * 480,
        y: lane.y + rand(-10, 10),
        radius: 18,
        hp: COMBAT.supplyCartHp,
        maxHp: COMBAT.supplyCartHp,
        reward: COMBAT.supplyCartReward,
        life: COMBAT.supplyCartLifeSec,
        bob: 0,
        hitFlash: 0,
        dead: false,
    };
    state.seq += 1;
    state.carts.push(cart);
    addEffect(state, "aura", cart.x, cart.y, { color: "#ffd76a", size: 22, duration: 0.7 });
    pushAlert(state, {
        kind: "cart",
        title: "中立补给车出现",
        text: "摧毁可得 " + Math.round(COMBAT.supplyCartReward) + " 金币，敌方也在抢",
    });
}

function updateMeteorMechanic(state, dt, pending) {
    if (!hasMechanic(state, "meteor")) return;
    const camp = state.campaign;
    if (camp.meteorWarn) {
        camp.meteorWarn.timer -= dt;
        if (camp.meteorWarn.timer > 0) return;
        const warn = camp.meteorWarn;
        camp.meteorWarn = null;
        const level = camp.level || 1;
        camp.meteorTimer = Math.max(
            COMBAT.meteorIntervalMin,
            COMBAT.meteorIntervalBase - level * COMBAT.meteorIntervalPerLevel
        );
        resolveMeteor(state, warn, pending);
        return;
    }
    camp.meteorTimer -= dt;
    if (camp.meteorTimer > 0) return;
    const level = camp.level || 1;
    const spot = pickMeteorSpot(state);
    // 落点尽量避开补给车：两个预警圈叠在一起容易被误读成同一个机制
    if (state.carts && state.carts.length) {
        for (let i = 0; i < state.carts.length; i += 1) {
            const cart = state.carts[i];
            if (cart.dead) continue;
            const dx = spot.x - cart.x;
            const dy = spot.y - cart.y;
            if (dx * dx + dy * dy < 60 * 60) {
                spot.x = clamp(spot.x + (dx >= 0 ? 80 : -80), 80, state.map.world.width - 80);
                break;
            }
        }
    }
    const warnSec = Math.max(0.1, COMBAT.meteorWarningSec);
    camp.meteorWarn = {
        x: spot.x,
        y: spot.y,
        radius: COMBAT.meteorRadius,
        total: warnSec,
        timer: warnSec,
    };
    camp.meteorTimer = Math.max(
        COMBAT.meteorIntervalMin,
        COMBAT.meteorIntervalBase - level * COMBAT.meteorIntervalPerLevel
    );
    addEffect(state, "aura", spot.x, spot.y, { color: "#ff8a55", size: 26, duration: 0.6 });
    pushAlert(state, {
        kind: "meteor",
        title: "陨火来袭",
        text: "红色落圈 " + warnSec.toFixed(1) + " 秒后点燃，先撤开单位",
    });
}

function updateProjectiles(state, dt, pending) {
    const projectiles = state.projectiles;
    for (let i = 0; i < projectiles.length; i += 1) {
        const projectile = projectiles[i];
        if (projectile.dead) continue;
        projectile.life -= dt;
        const target = projectile.target;
        if (
            projectile.life <= 0 ||
            !target ||
            target.dead ||
            (target.entityType === "base" && target.hp <= 0)
        ) {
            projectile.dead = true;
            continue;
        }
        const targetY = target.y - (target.entityType === "unit" ? 8 : target.entityType === "base" ? 26 : 16);
        const dx = target.x - projectile.x;
        const dy = targetY - projectile.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const step = projectile.speed * dt;
        if (dist <= step + 6) {
            projectile.x = target.x;
            projectile.y = targetY;
            applyDamage(state, target, projectile.dmg, projectile.team, pending);
            addEffect(state, "impact", target.x, targetY, {
                color: projectile.kind === "soul" ? "#b393ff" : projectile.kind === "bolt" ? "#8fe8ff" : "#ffe0a0",
                size: 9,
                duration: 0.28,
            });
            projectile.dead = true;
        } else if (dist > 0.001) {
            projectile.x += (dx / dist) * step;
            projectile.y += (dy / dist) * step;
            projectile.angle = Math.atan2(dy, dx);
        }
    }
    state.projectiles = projectiles.filter(function (projectile) { return !projectile.dead; });
}

function updateEffects(state, dt) {
    const effects = state.effects;
    for (let i = 0; i < effects.length; i += 1) {
        effects[i].age += dt;
    }
    state.effects = effects.filter(function (effect) { return effect.age < effect.duration; });
    const floaters = state.floaters;
    for (let i = 0; i < floaters.length; i += 1) {
        floaters[i].age += dt;
        floaters[i].y -= 26 * dt;
    }
    state.floaters = floaters.filter(function (floater) { return floater.age < floater.duration; });
}

function updateBases(state, dt, pending) {
    updateOneBase(state, state.playerBase, dt, pending);
    updateOneBase(state, state.enemyBase, dt, pending);
}

function updateOneBase(state, base, dt, pending) {
    if (!base || base.hp <= 0) return;
    base.flash = Math.max(0, base.flash - dt);
    base.sweep += dt;
    base.atkTimer = Math.max(0, base.atkTimer - dt);
    if (base.atkTimer > 0) return;
    const target = findNearestEnemyUnit(state, base.team, base.x, base.y, BASE_ATTACK_RANGE);
    if (!target) return;
    const dmg = BASE_ATTACK_DAMAGE * (base.team === "enemy" ? state.diff.dmgMul : 1);
    spawnProjectile(state, base, target, dmg, base.team, "bolt", "base");
    base.atkTimer = BASE_ATTACK_INTERVAL;
    base.flash = 0.16;
    pending.sfx.push("shot");
}

function updateAI(state, dt) {
    const ai = state.ai;
    if (ai.built >= state.diff.maxBuildings) return;
    ai.think -= dt;
    if (ai.think > 0) return;
    ai.think = rand(state.diff.thinkMin, state.diff.thinkMax);
    let incomeCount = 0;
    let producerCount = 0;
    let towerCount = 0;
    let supportCount = 0;
    for (let i = 0; i < state.buildings.length; i += 1) {
        const building = state.buildings[i];
        if (building.dead || building.team !== "enemy") continue;
        if (building.card.kind === "income") incomeCount += 1;
        else if (building.card.kind === "producer") producerCount += 1;
        else if (building.card.kind === "tower") towerCount += 1;
        else if (building.card.kind === "support") supportCount += 1;
    }
    const buildable = [];
    const cards = state.enemyRace.cards;
    for (let i = 0; i < cards.length; i += 1) {
        if (cards[i].cost > ai.gold + 0.01) continue;
        if (cards[i].kind === "spell") continue;
        if (cards[i].kind === "producer" && !canPlacePopulation(state, "enemy", cards[i]).ok) continue;
        buildable.push(cards[i]);
    }
    if (!buildable.length) return;
    let card = null;
    const wantIncome = state.diff.id === "recruit" ? 1 : 2;
    if (incomeCount < wantIncome) card = pickByKind(buildable, "income", 3);
    if (!card && producerCount < 1) card = pickByKind(buildable, "producer", 4);
    if (!card && towerCount < 1) card = pickByKind(buildable, "tower", 3);
    if (!card && supportCount < 1) card = pickByKind(buildable, "support", 1.4);
    if (!card) {
        const weighted = [];
        for (let i = 0; i < buildable.length; i += 1) {
            const kind = buildable[i].kind;
            const weight = kind === "producer" ? 4 : kind === "tower" ? 2.4 : kind === "income" ? 1.4 : 1;
            for (let w = 0; w < Math.ceil(weight); w += 1) weighted.push(buildable[i]);
        }
        if (weighted.length) card = weighted[Math.floor(Math.random() * weighted.length)];
    }
    if (!card) return;
    const cell = chooseAiCell(state, card);
    if (!cell) return;
    ai.gold -= card.cost;
    ai.built += 1;
    buildAt(state, "enemy", card, cell.gx, cell.gy, state.diff.buildMul);
}

function pickByKind(list, kind, weight) {
    const matches = [];
    for (let i = 0; i < list.length; i += 1) {
        if (list[i].kind === kind) matches.push(list[i]);
    }
    if (!matches.length) return null;
    if (Math.random() > weight / (weight + 1)) return null;
    return matches[Math.floor(Math.random() * matches.length)];
}

function chooseAiCell(state, card) {
    const map = state.map;
    const zone = map.zones.enemy;
    let best = null;
    for (let gx = 0; gx < zone.cols; gx += 1) {
        for (let gy = 0; gy < map.grid.rows; gy += 1) {
            if (!validatePlacement(state, "enemy", gx, gy).ok) continue;
            const cellY = map.grid.originY + (gy + 0.5) * map.grid.size;
            const laneDist = Math.abs(cellY - getNearestLane(map, cellY).y);
            let score = Math.random() * 6;
            if (card.kind === "tower" || card.kind === "support") {
                score += (zone.cols - gx) * 7 + Math.max(0, 94 - laneDist);
            } else if (card.kind === "income") {
                score += gx * 7 + 14;
            } else {
                score += (zone.cols - gx) * 2 + Math.max(0, 72 - Math.abs(laneDist - 80));
            }
            if (!best || score > best.score) best = { gx: gx, gy: gy, score: score };
        }
    }
    return best;
}

function updateCamera(state, dt) {
    const view = state.view;
    const maxX = Math.max(0, state.map.world.width - view.viewW);
    if (state.heroMode && state.heroState) {
        const hero = findHeroUnit(state);
        const focus = hero ? hero.x : state.playerBase.x + 40;
        view.targetX = clamp(focus - view.viewW * 0.5, 0, maxX);
    }
    view.targetX = clamp(view.targetX, 0, maxX);
    view.cameraX += (view.targetX - view.cameraX) * Math.min(1, dt * 9);
    if (Math.abs(view.targetX - view.cameraX) < 0.2) view.cameraX = view.targetX;
}

function checkResult(state) {
    if (state.result) return;
    if (!state.enemyBaseLowWarned && state.enemyBase && state.enemyBase.hp > 0 && state.enemyBase.hp <= state.enemyBase.maxHp * 0.25) {
        state.enemyBaseLowWarned = true;
        pushAlert(state, {
            kind: "enemyLow",
            title: "敌方城堡告急",
            text: "再推一波就能拆掉它",
        });
    }
    let victory = null;
    const objective = state.campaign ? state.campaign.objective : null;
    if (objective) {
        const elapsed = state.stats.elapsed;
        if (state.playerBase.hp <= 0) victory = false;
        else if (objective.type === "survive") {
            if (elapsed >= objective.durationSec) victory = true;
        } else if (objective.type === "raze") {
            if (state.stats.razed >= objective.count) victory = true;
            else if (objective.timeLimitSec && elapsed >= objective.timeLimitSec) victory = false;
        } else if (objective.type === "escort") {
            const hero = findHeroUnit(state);
            if (state.heroDeployed && !hero) victory = false;
            else if (hero && Math.abs(hero.x - state.enemyBase.x) <= 70) victory = true;
            else if (objective.timeLimitSec && elapsed >= objective.timeLimitSec) victory = false;
        }
    }
    if (victory === null) {
        if (state.enemyBase.hp <= 0) victory = true;
        else if (state.playerBase.hp <= 0) victory = false;
    }
    if (victory === null) return;
    state.result = {
        victory: victory,
        elapsed: state.stats.elapsed,
        kills: state.stats.kills,
        losses: state.stats.losses,
        razed: state.stats.razed,
        built: state.stats.built,
        trained: state.stats.trained,
        raceName: state.race.name,
        enemyName: state.enemyRace.name,
        mapName: state.map.name,
        difficultyName: state.diff.name,
        mode: state.mode === "campaign" ? "campaign" : "normal",
        campaignLevel: state.campaign ? state.campaign.level : 0,
        campaignObjective: objective ? objective.type : "",
        campaignObjectiveText: objective ? objectiveText(objective) : "",
        campaignTitle: state.campaign ? state.campaign.title : "",
        campaignEndless: state.campaign ? !!state.campaign.endless : false,
        campaignMechanics: state.campaign && state.campaign.mechanicDefs ? state.campaign.mechanicDefs.map(function (item) { return item.name; }) : [],
        campaignBuffCount: state.campaign && state.campaign.buffs ? state.campaign.buffs.length : 0,
        heroLevel: state.heroState ? state.heroState.level : 0,
    };
    state.active = false;
    state.placing = null;
    state.selectedUid = null;
    state.heroInput = { x: 0, y: 0 };
}

export class BattleSystem {
    constructor(options) {
        this.id = "battle";
        this.data = options.data;
        this.ctx = null;
        this.store = null;
        this.events = null;
        this.state = null;
        this.disposers = [];
        this.lastSelection = null;
    }

    init(ctx) {
        this.ctx = ctx;
        this.store = ctx.store;
        this.events = ctx.events;
        this.state = ctx.state;
        const listen = (event, handler) => {
            this.disposers.push(this.events.on(event, handler));
        };
        listen("ui:startMatch", (payload) => this.startMatch(payload));
        listen("ui:restart", () => this.restartMatch());
        listen("ui:quit", () => this.quitToMenu());
        listen("ui:surrender", () => this.surrender());
        listen("ui:pause", () => {
            if (!this.state.is("playing")) return;
            this.store.mutate((draft) => {
                draft.heroInput = { x: 0, y: 0 };
            });
            this.state.setState("paused");
        });
        listen("ui:resume", () => {
            if (this.state.is("paused")) this.state.setState("playing");
        });
        listen("ui:selectCard", (payload) => this.selectCard(payload));
        listen("ui:hoverCell", (payload) => this.hoverCell(payload));
        listen("ui:clearHover", () => this.clearHover());
        listen("ui:placeCard", (payload) => this.placeCard(payload));
        listen("ui:toggleHeroMode", () => this.toggleHeroMode());
        listen("ui:useSkill", (payload) => this.useHeroSkill(payload));
        listen("hero:input", (payload) => this.setHeroInput(payload));
        listen("camera:pan", (payload) => this.panCamera(payload));
        listen("camera:jump", (payload) => this.jumpCamera(payload));
        listen("view:resize", (payload) => this.resizeView(payload));
    }

    teardown() {
        for (let i = 0; i < this.disposers.length; i += 1) {
            try {
                this.disposers[i]();
            } catch (error) {
                // 清理失败不影响退出
            }
        }
        this.disposers = [];
    }

    replaceWorld(world) {
        this.store.mutate((draft) => {
            const keys = Object.keys(draft);
            for (let i = 0; i < keys.length; i += 1) delete draft[keys[i]];
            Object.assign(draft, world);
        });
    }

    startMatch(payload) {
        if (!this.state.is("menu") && !this.state.is("result")) return;
        const profile = getProfile();
        const selection = normalizeSelection(this.data, payload, profile);
        this.lastSelection = selection;
        const world = createBattleWorld(this.data, selection, profile);
        this.replaceWorld(world);
        this.state.setState("playing");
        this.emitBattleStarted(world);
        this.events.emit("sfx:play", { name: "start" });
    }

    emitBattleStarted(world) {
        this.events.emit("battle:started", {
            raceId: world.race.id,
            raceName: world.race.name,
            enemyRaceId: world.enemyRace.id,
            enemyName: world.enemyRace.name,
            mapId: world.map.id,
            difficultyId: world.diff.id,
            mode: world.mode,
            level: world.campaign ? world.campaign.level : 0,
            campaignTitle: world.campaign ? world.campaign.title : "",
            buffs: world.campaign ? world.campaign.buffs.slice() : [],
            heroId: world.heroState ? world.heroState.heroId : "",
            heroName: world.heroState ? world.heroState.name : "",
        });
    }

    restartMatch() {
        if (!this.state.is("result") && !this.state.is("paused") && !this.state.is("playing")) return;
        const current = this.store.get();
        const selection = current.config || this.lastSelection;
        if (!selection) return;
        const profile = getProfile();
        const world = createBattleWorld(this.data, selection, profile);
        this.replaceWorld(world);
        this.state.setState("playing");
        this.emitBattleStarted(world);
        this.events.emit("sfx:play", { name: "start" });
    }

    quitToMenu() {
        if (this.state.is("menu")) return;
        this.store.mutate((draft) => {
            draft.mode = "menu";
            draft.active = false;
            draft.placing = null;
            draft.selectedUid = null;
            draft.heroMode = false;
            draft.heroInput = { x: 0, y: 0 };
        });
        this.state.setState("menu");
    }

    surrender() {
        if (!this.state.is("playing") && !this.state.is("paused")) return;
        const state = this.store.get();
        if (!state.active) return;
        this.store.mutate((draft) => {
            if (!draft.active) return;
            draft.playerBase.hp = 0;
            draft.active = false;
            draft.placing = null;
            draft.selectedUid = null;
            const stats = draft.stats;
            draft.result = {
                victory: false,
                elapsed: stats.elapsed,
                kills: stats.kills,
                losses: stats.losses,
                razed: stats.razed,
                built: stats.built,
                trained: stats.trained,
                raceName: draft.race.name,
                enemyName: draft.enemyRace.name,
                mapName: draft.map.name,
                difficultyName: draft.diff.name,
                mode: draft.mode === "campaign" ? "campaign" : "normal",
                campaignLevel: draft.campaign ? draft.campaign.level : 0,
                campaignTitle: draft.campaign ? draft.campaign.title : "",
                campaignEndless: draft.campaign ? !!draft.campaign.endless : false,
                campaignMechanics: draft.campaign && draft.campaign.mechanicDefs ? draft.campaign.mechanicDefs.map(function (item) { return item.name; }) : [],
                campaignBuffCount: draft.campaign && draft.campaign.buffs ? draft.campaign.buffs.length : 0,
                heroLevel: draft.heroState ? draft.heroState.level : 0,
            };
            draft.resultAnnounced = true;
            draft.heroInput = { x: 0, y: 0 };
            addEffect(draft, "explode", draft.playerBase.x, draft.playerBase.y, {
                color: "#ff9c74",
                size: 52,
                duration: 0.9,
            });
        });
        const result = this.awardResult(this.store.get());
        this.state.setState("result");
        this.events.emit("battle:ended", result);
        this.events.emit("sfx:play", { name: "defeat" });
    }

    /**
     * 预览专用预置：把一局战斗推进到“最后一击前”的合法战况。
     * 结算仍由真实战斗伤害与 battle.ended 事件产生，不直接写胜负。
     */
    prepareFinalPush() {
        if (this.state.is("menu")) {
            const profile = getProfile();
            const selection = this.lastSelection || {
                mode: "normal",
                raceId: this.data.races[0].id,
                mapId: this.data.maps[0].id,
                difficultyId: "veteran",
                enemyRaceId: this.data.races[0].rival,
                heroId: getSelectedHeroId(profile, this.data, this.data.races[0].id),
            };
            const world = createBattleWorld(this.data, selection, profile);
            this.replaceWorld(world);
            this.state.setState("playing");
            this.emitBattleStarted(world);
        }
        if (!this.state.is("playing")) return false;
        const live = this.store.get();
        if (!live.active) return false;
        this.store.mutate((draft) => {
            const map = draft.map;
            const lane = getNearestLane(map, map.bases.enemy.y);
            draft.buildings = draft.buildings.filter(function (building) {
                return building.team !== "enemy";
            });
            draft.units = draft.units.filter(function (unit) {
                return unit.team !== "enemy";
            });
            draft.enemyBase.hp = Math.min(draft.enemyBase.hp, 12);
            const race = draft.race;
            let unitId = "knight";
            if (!race.units[unitId]) unitId = Object.keys(race.units)[0];
            spawnUnit(draft, {
                team: "player",
                x: draft.enemyBase.x - 84,
                y: lane.y,
                race: race,
                card: { spawn: { unit: unitId } },
            });
            const maxX = Math.max(0, map.world.width - (draft.view.viewW || 420));
            draft.view.cameraX = maxX;
            draft.view.targetX = maxX;
            addEffect(draft, "aura", draft.enemyBase.x, draft.enemyBase.y - 30, {
                color: "#ffd76a",
                size: 64,
                duration: 1.2,
            });
        });
        return true;
    }

    selectCard(payload) {
        if (!this.state.is("playing")) return;
        const uid = payload && payload.uid;
        this.store.mutate((draft) => {
            if (!uid) {
                draft.selectedUid = null;
                draft.placing = null;
                return;
            }
            const slot = findHandSlot(draft, uid);
            if (!slot || !slot.cardId) return;
            draft.selectedUid = draft.selectedUid === uid ? null : uid;
            draft.placing = null;
        });
    }

    hoverCell(payload) {
        if (!this.state.is("playing")) return;
        const state = this.store.get();
        if (!state.active) return;
        const uid = (payload && payload.uid) || state.selectedUid;
        const slot = findHandSlot(state, uid);
        if (!slot || !slot.cardId || payload.gx == null || payload.gy == null) {
            this.clearHover();
            return;
        }
        const card = findCard(state.race, slot.cardId);
        if (!card) return;
        const inspect = inspectionForCard(state, card, payload.gx, payload.gy, state.gold);
        this.store.mutate((draft) => {
            draft.placing = {
                uid: slot.uid,
                cardId: card.id,
                card: card,
                gx: payload.gx,
                gy: payload.gy,
                valid: inspect.ok,
                reason: inspect.reason,
                upgrade: !!inspect.upgrade,
                upgradeLevel: inspect.level || 0,
                cost: inspect.cost != null ? inspect.cost : card.cost,
            };
        });
    }

    clearHover() {
        if (!this.state.is("playing")) return;
        this.store.mutate((draft) => {
            draft.placing = null;
        });
    }

    placeCard(payload) {
        if (!this.state.is("playing")) return;
        const state = this.store.get();
        if (!state.active) return;
        const uid = (payload && payload.uid) || state.selectedUid;
        const slot = findHandSlot(state, uid);
        if (!slot || !slot.cardId) {
            this.toast("这张牌还没准备好", "warn");
            return;
        }
        const card = findCard(state.race, slot.cardId);
        if (!card) return;
        if (card.kind === "spell") {
            const wx = payload && typeof payload.wx === "number" ? payload.wx : null;
            const wy = payload && typeof payload.wy === "number" ? payload.wy : null;
            if (wx === null || wy === null) {
                this.toast("把法术拖到战场上空再松手", "warn");
                return;
            }
            if (state.gold + 1e-6 < card.cost) {
                this.toast("释放需要 " + card.cost + " 金币", "warn");
                this.events.emit("sfx:play", { name: "error" });
                return;
            }
            let casted = null;
            this.store.mutate((draft) => {
                const liveSlot = findHandSlot(draft, uid);
                if (!liveSlot || liveSlot.cardId !== card.id) return;
                if (draft.gold + 1e-6 < card.cost) return;
                const sfx = [];
                const result = castBattleSpell(draft, card, wx, wy, { sfx: sfx });
                if (!result.ok) {
                    casted = { ok: false, reason: result.reason, sfx: sfx };
                    return;
                }
                draft.gold -= card.cost;
                draft.stats.spellsCast = (draft.stats.spellsCast || 0) + 1;
                draft.selectedUid = null;
                draft.placing = null;
                liveSlot.cardId = null;
                liveSlot.uid = null;
                liveSlot.refill = HAND_REFILL_SECONDS;
                draft.deckQueue.push(card.id);
                casted = { ok: true, sfx: sfx };
            });
            if (!casted) {
                this.toast("这张牌还没准备好", "warn");
                return;
            }
            for (let i = 0; i < (casted.sfx || []).length; i += 1) {
                this.events.emit("sfx:play", { name: casted.sfx[i] });
            }
            if (!casted.ok) {
                this.toast(casted.reason || "法术释放失败", "warn");
                this.events.emit("sfx:play", { name: "error" });
            }
            return;
        }
        const gx = payload && payload.gx;
        const gy = payload && payload.gy;
        if (typeof gx !== "number" || typeof gy !== "number") {
            this.toast("请拖到己方棋盘格上建造", "warn");
            return;
        }
        const inspect = inspectionForCard(state, card, gx, gy, state.gold);
        if (!inspect.ok) {
            this.toast(inspect.reason, "warn");
            this.events.emit("sfx:play", { name: "error" });
            return;
        }
        let upgraded = false;
        this.store.mutate((draft) => {
            const liveSlot = findHandSlot(draft, uid);
            if (!liveSlot || liveSlot.cardId !== card.id) return;
            const liveInspect = inspectionForCard(draft, card, gx, gy, draft.gold);
            if (!liveInspect.ok) return;
            draft.gold -= liveInspect.cost;
            let building = null;
            if (liveInspect.upgrade && liveInspect.building) {
                building = upgradeBuilding(draft, liveInspect.building, card);
                upgraded = true;
                draft.stats.upgraded = (draft.stats.upgraded || 0) + 1;
            } else {
                building = buildAt(draft, "player", card, gx, gy, draft.playerMods ? draft.playerMods.buildTimeMul : 1);
                building.flash = 0.25;
                draft.stats.built += 1;
                addEffect(draft, "build", building.x, building.y, {
                    color: "#ffe0a0",
                    size: 22,
                    duration: 0.55,
                });
            }
            draft.selectedUid = null;
            draft.placing = null;
            liveSlot.cardId = null;
            liveSlot.uid = null;
            liveSlot.refill = HAND_REFILL_SECONDS;
            draft.deckQueue.push(card.id);
        });
        this.events.emit("sfx:play", { name: upgraded ? "complete" : "build" });
    }

    panCamera(payload) {
        if (!this.state.is("playing")) return;
        if (this.store.get().heroMode) return;
        const dx = (payload && payload.dxPx) || 0;
        if (!dx) return;
        this.store.mutate((draft) => {
            const scale = draft.view.scale || 1;
            const maxX = Math.max(0, draft.map.world.width - draft.view.viewW);
            draft.view.targetX = clamp(draft.view.targetX - dx / scale, 0, maxX);
        });
    }

    jumpCamera(payload) {
        if (!this.state.is("playing")) return;
        const to = (payload && payload.to) || "front";
        this.store.mutate((draft) => {
            draft.heroMode = false;
            draft.heroInput = { x: 0, y: 0 };
            const maxX = Math.max(0, draft.map.world.width - draft.view.viewW);
            if (to === "base") {
                draft.view.targetX = 0;
                return;
            }
            if (to === "enemy") {
                draft.view.targetX = maxX;
                return;
            }
            let minEnemy = Infinity;
            let maxPlayer = -Infinity;
            for (let i = 0; i < draft.units.length; i += 1) {
                const unit = draft.units[i];
                if (unit.dead) continue;
                if (unit.team === "player" && unit.x > maxPlayer) maxPlayer = unit.x;
                if (unit.team === "enemy" && unit.x < minEnemy) minEnemy = unit.x;
            }
            let focus = (draft.map.zones.player.x + draft.map.zones.player.cols * draft.map.grid.size + draft.map.zones.enemy.x) / 2;
            if (maxPlayer > -Infinity && minEnemy < Infinity) focus = (maxPlayer + minEnemy) / 2;
            else if (maxPlayer > -Infinity) focus = maxPlayer;
            else if (minEnemy < Infinity) focus = minEnemy;
            draft.view.targetX = clamp(focus - draft.view.viewW * 0.5, 0, maxX);
        });
    }

    resizeView(payload) {
        const state = this.store.get();
        if (!state || !state.map) return;
        const width = Math.max(1, Math.round((payload && payload.width) || 0));
        const height = Math.max(1, Math.round((payload && payload.height) || 0));
        this.store.mutate((draft) => {
            const scale = Math.max(0.25, height / draft.map.world.height);
            const viewW = Math.min(draft.map.world.width, width / scale);
            draft.view.stageW = width;
            draft.view.stageH = height;
            draft.view.scale = scale;
            draft.view.viewW = viewW;
            const maxX = Math.max(0, draft.map.world.width - viewW);
            draft.view.cameraX = clamp(draft.view.cameraX, 0, maxX);
            draft.view.targetX = clamp(draft.view.targetX, 0, maxX);
        });
    }

    toggleHeroMode() {
        if (!this.state.is("playing")) return;
        const world = this.store.get();
        if (!world.heroState) {
            this.toast("本局没有可操控的英雄", "warn");
            return;
        }
        this.store.mutate((draft) => {
            draft.heroMode = !draft.heroMode;
            draft.heroInput = { x: 0, y: 0 };
            if (draft.heroMode) draft.heroModeUsed = true;
        });
        const active = this.store.get();
        this.toast(
            active.heroMode ? "已接管英雄：拖动屏幕移动，点击技能释放" : "已切回城市视角",
            "info"
        );
        this.events.emit("battle:heroMode", { active: !!active.heroMode });
    }

    setHeroInput(payload) {
        if (!this.state.is("playing")) return;
        const x = clamp(typeof payload.x === "number" ? payload.x : 0, -1, 1);
        const y = clamp(typeof payload.y === "number" ? payload.y : 0, -1, 1);
        this.store.mutate((draft) => {
            if (!draft.heroMode || !draft.heroState || !draft.heroState.alive) {
                draft.heroInput = { x: 0, y: 0 };
                return;
            }
            draft.heroInput = { x: x, y: y };
        });
    }

    useHeroSkill(payload) {
        if (!this.state.is("playing")) return;
        const index = Math.floor(Number(payload && payload.index));
        const world = this.store.get();
        const status = world.heroState;
        if (!status || !status.skills[index]) {
            this.toast("尚未解锁该技能", "warn");
            return;
        }
        if (!status.alive) {
            this.toast("英雄正在复活", "warn");
            this.events.emit("sfx:play", { name: "error" });
            return;
        }
        if (status.skills[index].remaining > 0) {
            this.toast("技能冷却中", "warn");
            this.events.emit("sfx:play", { name: "error" });
            return;
        }
        const pending = { sfx: [] };
        let usedName = "";
        this.store.mutate((draft) => {
            const live = findHeroUnit(draft);
            const skill = draft.heroState ? draft.heroState.skills[index] : null;
            if (!live || !skill || skill.remaining > 0) return;
            castHeroSkill(draft, live, skill, pending);
            skill.remaining = skill.cooldown;
            draft.stats.skillUses += 1;
            usedName = skill.name;
        });
        for (let i = 0; i < pending.sfx.length; i += 1) {
            this.events.emit("sfx:play", { name: pending.sfx[i] });
        }
        if (usedName) this.events.emit("battle:skill", { index: index, name: usedName });
    }

    awardResult(world) {
        if (!world || !world.result || world.rewardSettled) return world ? world.result : null;
        const profile = getProfile();
        const isCampaign = world.result.mode === "campaign";
        let firstClear = false;
        if (isCampaign && world.result.victory && world.campaign) {
            firstClear = recordCampaignVictory(profile, world.campaign.level);
        }
        const summary = {
            victory: !!world.result.victory,
            kills: world.result.kills || 0,
            elapsed: world.result.elapsed || 0,
            firstClear: firstClear,
        };
        if (isCampaign && world.result.victory && world.campaign) {
            summary.baseCurrency = world.campaign.reward.currency;
            summary.firstClearBonus = world.campaign.reward.firstClear;
        }
        const rewardInfo = computeReward(profile, this.data.meta, isCampaign ? "campaign" : "normal", summary);
        grantCurrency(profile, rewardInfo.amount);
        const record = recordBattle(profile, this.data.meta, {
            mode: isCampaign ? "campaign" : "normal",
            victory: !!world.result.victory,
            level: world.campaign ? world.campaign.level : 0,
            endless: world.campaign ? !!world.campaign.endless : false,
            raceId: world.race ? world.race.id : "",
            elapsed: world.result.elapsed || 0,
            kills: world.result.kills || 0,
            losses: world.result.losses || 0,
            heroModeUsed: !!world.heroModeUsed,
            heroLevel: world.heroState ? world.heroState.level : 0,
            skillUses: world.stats ? world.stats.skillUses || 0 : 0,
            hp: world.playerBase ? world.playerBase.hp : 0,
            maxHp: world.playerBase ? world.playerBase.maxHp : 1,
        });
        const total = profile.currency;
        const result = Object.assign({}, world.result, {
            rewardCurrency: rewardInfo.amount,
            currencyTotal: total,
            firstClear: firstClear,
            campaignUnlocked: profile.campaign.unlocked,
            campaignBest: profile.campaign.best,
            stars: record.stars,
            starGain: record.starGain,
            starMerit: record.starMerit,
            starMilestone: record.milestone,
            bestTime: record.bestTime,
            newRecord: record.newRecord,
            starTargetSec: record.targetSec,
            hpRatio: record.hpRatio,
            totalStars: record.totalStars,
            dailyDone: record.daily ? record.daily.map(function (item) { return item.name; }) : [],
            weeklyDone: record.weekly ? record.weekly.name : "",
            achievements: record.achievements || [],
        });
        this.store.mutate((draft) => {
            draft.result = result;
            draft.rewardSettled = true;
        });
        const timeTotal = campaignBestTimeTotal(profile);
        reportBattleScore({
            endless: isCampaign && !!world.campaign && !!world.campaign.endless && !!world.result.victory,
            endlessLevel: world.campaign ? world.campaign.level : 0,
            campaignTimeMs: timeTotal.seconds > 0 ? Math.round(timeTotal.seconds * 1000) : 0,
            clearedLevels: timeTotal.cleared,
            raceName: world.race ? world.race.name : "",
        });
        scheduleCloudSync();
        return result;
    }

    toast(text, tone) {
        this.events.emit("battle:toast", { text: text, tone: tone || "info" });
    }

    update(deltaMs) {
        const state = this.store.get();
        if (!state || !state.active) return;
        const dt = Math.min(deltaMs, 90) / 1000;
        if (dt <= 0) return;
        const pending = { sfx: [] };
        this.store.mutate((draft) => {
            draft.time += dt;
            draft.stats.elapsed = draft.time;
            updateCamera(draft, dt);
            updateEconomy(draft, dt);
            updateHand(draft, dt);
            updateBuildings(draft, dt, pending);
            updateAuras(draft, dt);
            updateHeroSystem(draft, dt, pending);
            updateUnits(draft, dt, pending);
            updateProjectiles(draft, dt, pending);
                updateSpells(draft, dt, pending);
            updateEffects(draft, dt);
            updateBases(draft, dt, pending);
            updateAI(draft, dt);
            updateCampaignMechanics(draft, dt, pending);
            draft.buildings = draft.buildings.filter(function (building) { return !building.dead; });
            checkResult(draft);
        });
        for (let i = 0; i < pending.sfx.length; i += 1) {
            this.events.emit("sfx:play", { name: pending.sfx[i] });
        }
        const after = this.store.get();
        if (after.alertQueue && after.alertQueue.length) {
            const alerts = after.alertQueue.slice();
            this.store.mutate((draft) => {
                draft.alertQueue = [];
            });
            for (let i = 0; i < alerts.length; i += 1) {
                this.events.emit("battle:alert", alerts[i]);
            }
        }
        if (after.result && !after.resultAnnounced) {
            const result = this.awardResult(after);
            this.store.mutate((draft) => {
                draft.resultAnnounced = true;
            });
            if (this.state.is("playing")) this.state.setState("result");
            this.events.emit("battle:ended", result);
            this.events.emit("sfx:play", { name: result.victory ? "victory" : "defeat" });
        }
    }
}
