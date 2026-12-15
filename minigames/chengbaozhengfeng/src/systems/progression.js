/**
 * 局外成长与持久化：战功、天赋、卡牌解锁、英雄技能、主线进度。
 * 存档走 core/save.js 的项目隔离 key，业务层不直接触碰 localStorage。
 */
import { loadJson, saveJson } from "../core/save.js";

const PROFILE_KEY = "cgProfileV1";

let cachedProfile = null;

function defaultProfile() {
    return {
        version: 1,
        currency: 0,
        tutorialDone: false,
        talents: {},
        cards: [],
        heroSkills: {},
        skillLevels: {},
        selectedHero: {},
        campaign: { unlocked: 1, best: 0, stars: {}, bestTime: {} },
        daily: { day: "", counts: {}, claimed: {} },
        weekly: { week: "", count: 0, claimed: false },
        achievements: {},
        starMilestone: 0,
        stats: {
            battles: 0,
            wins: 0,
            losses: 0,
            bestKills: 0,
            noLossWins: 0,
            noHeroWins: 0,
            clutchWins: 0,
            fastWins: 0,
            raceWins: [],
            heroLevelMax: 0,
            adsWatched: 0,
            endlessBest: 0,
            talentMaxed: 0,
            totalSeconds: 0,
        },
        royalUntil: 0,
        iapOrders: {},
        adClaims: { day: "", count: 0 },
        decks: {},
        cardStars: {},
        updatedAt: 0,
    };
}

function safeInt(value, fallback) {
    const num = typeof value === "number" ? value : parseInt(value, 10);
    if (!isFinite(num)) return fallback;
    return Math.max(0, Math.floor(num));
}

function normalizeProfile(raw) {
    const profile = defaultProfile();
    if (!raw || typeof raw !== "object") return profile;
    profile.currency = safeInt(raw.currency, 0);
    profile.tutorialDone = raw.tutorialDone === true;
    profile.talents = {};
    if (raw.talents && typeof raw.talents === "object") {
        for (const key in raw.talents) {
            if (Object.prototype.hasOwnProperty.call(raw.talents, key)) {
                profile.talents[key] = safeInt(raw.talents[key], 0);
            }
        }
    }
    profile.cards = [];
    if (Array.isArray(raw.cards)) {
        for (let i = 0; i < raw.cards.length; i += 1) {
            if (typeof raw.cards[i] === "string" && profile.cards.indexOf(raw.cards[i]) < 0) {
                profile.cards.push(raw.cards[i]);
            }
        }
    }
    profile.heroSkills = {};
    if (raw.heroSkills && typeof raw.heroSkills === "object") {
        for (const heroId in raw.heroSkills) {
            if (!Object.prototype.hasOwnProperty.call(raw.heroSkills, heroId)) continue;
            const list = raw.heroSkills[heroId];
            if (!Array.isArray(list)) continue;
            const clean = [];
            for (let i = 0; i < list.length; i += 1) {
                if (typeof list[i] === "string" && clean.indexOf(list[i]) < 0) clean.push(list[i]);
            }
            profile.heroSkills[heroId] = clean;
        }
    }
    profile.skillLevels = {};
    if (raw.skillLevels && typeof raw.skillLevels === "object") {
        for (const key in raw.skillLevels) {
            if (!Object.prototype.hasOwnProperty.call(raw.skillLevels, key)) continue;
            const level = safeInt(raw.skillLevels[key], 0);
            if (level > 0) profile.skillLevels[key] = level;
        }
    }
    profile.selectedHero = {};
    if (raw.selectedHero && typeof raw.selectedHero === "object") {
        for (const raceId in raw.selectedHero) {
            if (!Object.prototype.hasOwnProperty.call(raw.selectedHero, raceId)) continue;
            if (typeof raw.selectedHero[raceId] === "string") {
                profile.selectedHero[raceId] = raw.selectedHero[raceId];
            }
        }
    }
    if (raw.campaign && typeof raw.campaign === "object") {
        profile.campaign.unlocked = Math.max(1, safeInt(raw.campaign.unlocked, 1));
        profile.campaign.best = safeInt(raw.campaign.best, 0);
        profile.campaign.stars = {};
        if (raw.campaign.stars && typeof raw.campaign.stars === "object") {
            for (const levelKey in raw.campaign.stars) {
                if (!Object.prototype.hasOwnProperty.call(raw.campaign.stars, levelKey)) continue;
                const stars = Math.min(3, safeInt(raw.campaign.stars[levelKey], 0));
                if (stars > 0) profile.campaign.stars[levelKey] = stars;
            }
        }
        profile.campaign.bestTime = {};
        if (raw.campaign.bestTime && typeof raw.campaign.bestTime === "object") {
            for (const levelKey in raw.campaign.bestTime) {
                if (!Object.prototype.hasOwnProperty.call(raw.campaign.bestTime, levelKey)) continue;
                const time = safeInt(raw.campaign.bestTime[levelKey], 0);
                if (time > 0) profile.campaign.bestTime[levelKey] = time;
            }
        }
    }
    profile.royalUntil = safeInt(raw.royalUntil, 0);
    profile.iapOrders = {};
    if (raw.iapOrders && typeof raw.iapOrders === "object") {
        for (const orderId in raw.iapOrders) {
            if (!Object.prototype.hasOwnProperty.call(raw.iapOrders, orderId)) continue;
            if (orderId) profile.iapOrders[orderId] = safeInt(raw.iapOrders[orderId], 0);
        }
    }
    profile.adClaims = { day: "", count: 0 };
    if (raw.adClaims && typeof raw.adClaims === "object") {
        profile.adClaims.day = typeof raw.adClaims.day === "string" ? raw.adClaims.day : "";
        profile.adClaims.count = safeInt(raw.adClaims.count, 0);
    }
    profile.daily = { day: "", counts: {}, claimed: {} };
    if (raw.daily && typeof raw.daily === "object") {
        profile.daily.day = typeof raw.daily.day === "string" ? raw.daily.day : "";
        if (raw.daily.counts && typeof raw.daily.counts === "object") {
            for (const key in raw.daily.counts) {
                if (!Object.prototype.hasOwnProperty.call(raw.daily.counts, key)) continue;
                const value = safeInt(raw.daily.counts[key], 0);
                if (value > 0) profile.daily.counts[key] = value;
            }
        }
        if (raw.daily.claimed && typeof raw.daily.claimed === "object") {
            for (const key in raw.daily.claimed) {
                if (!Object.prototype.hasOwnProperty.call(raw.daily.claimed, key)) continue;
                if (raw.daily.claimed[key]) profile.daily.claimed[key] = 1;
            }
        }
    }
    profile.weekly = { week: "", count: 0, claimed: false };
    if (raw.weekly && typeof raw.weekly === "object") {
        profile.weekly.week = typeof raw.weekly.week === "string" ? raw.weekly.week : "";
        profile.weekly.count = safeInt(raw.weekly.count, 0);
        profile.weekly.claimed = raw.weekly.claimed === true;
    }
    profile.achievements = {};
    if (raw.achievements && typeof raw.achievements === "object") {
        for (const key in raw.achievements) {
            if (!Object.prototype.hasOwnProperty.call(raw.achievements, key)) continue;
            if (raw.achievements[key]) profile.achievements[key] = 1;
        }
    }
    profile.stats = {
        battles: 0, wins: 0, losses: 0, bestKills: 0, noLossWins: 0, noHeroWins: 0,
        clutchWins: 0, fastWins: 0, raceWins: [], heroLevelMax: 0, adsWatched: 0,
        endlessBest: 0, talentMaxed: 0,
    };
    if (raw.stats && typeof raw.stats === "object") {
        profile.stats.battles = safeInt(raw.stats.battles, 0);
        profile.stats.wins = safeInt(raw.stats.wins, 0);
        profile.stats.losses = safeInt(raw.stats.losses, 0);
        profile.stats.bestKills = safeInt(raw.stats.bestKills, 0);
        profile.stats.noLossWins = safeInt(raw.stats.noLossWins, 0);
        profile.stats.noHeroWins = safeInt(raw.stats.noHeroWins, 0);
        profile.stats.clutchWins = safeInt(raw.stats.clutchWins, 0);
        profile.stats.fastWins = safeInt(raw.stats.fastWins, 0);
        profile.stats.heroLevelMax = safeInt(raw.stats.heroLevelMax, 0);
        profile.stats.adsWatched = safeInt(raw.stats.adsWatched, 0);
        profile.stats.endlessBest = safeInt(raw.stats.endlessBest, 0);
        profile.stats.talentMaxed = safeInt(raw.stats.talentMaxed, 0);
        if (Array.isArray(raw.stats.raceWins)) {
            for (let i = 0; i < raw.stats.raceWins.length; i += 1) {
                const raceId = raw.stats.raceWins[i];
                if (typeof raceId === "string" && profile.stats.raceWins.indexOf(raceId) < 0) {
                    profile.stats.raceWins.push(raceId);
                }
            }
        }
    }
    profile.starMilestone = safeInt(raw.starMilestone, 0);
    profile.updatedAt = safeInt(raw.updatedAt, 0);
    profile.decks = {};
    if (raw.decks && typeof raw.decks === "object") {
        for (const raceId in raw.decks) {
            if (!Object.prototype.hasOwnProperty.call(raw.decks, raceId)) continue;
            const entry = raw.decks[raceId];
            if (!entry || typeof entry !== "object") continue;
            const clean = { slot: entry.slot === "B" ? "B" : "A" };
            const slots = ["A", "B"];
            for (let s = 0; s < slots.length; s += 1) {
                const list = entry[slots[s]];
                if (!Array.isArray(list)) continue;
                const ids = [];
                for (let i = 0; i < list.length; i += 1) {
                    if (typeof list[i] === "string" && ids.indexOf(list[i]) < 0) ids.push(list[i]);
                }
                clean[slots[s]] = ids;
            }
            profile.decks[raceId] = clean;
        }
    }
    profile.cardStars = {};
    if (raw.cardStars && typeof raw.cardStars === "object") {
        for (const cardId in raw.cardStars) {
            if (!Object.prototype.hasOwnProperty.call(raw.cardStars, cardId)) continue;
            const star = safeInt(raw.cardStars[cardId], 1);
            if (star > 1) profile.cardStars[cardId] = Math.min(3, star);
        }
    }
    return profile;
}

export function getProfile() {
    if (!cachedProfile) cachedProfile = normalizeProfile(loadJson(PROFILE_KEY, null));
    return cachedProfile;
}

export function saveProfile(profile) {
    profile.updatedAt = Date.now();
    cachedProfile = profile;
    saveJson(PROFILE_KEY, profile);
}

function unionList(a, b) {
    const out = [];
    const lists = [a, b];
    for (let l = 0; l < lists.length; l += 1) {
        const list = Array.isArray(lists[l]) ? lists[l] : [];
        for (let i = 0; i < list.length; i += 1) {
            if (typeof list[i] === "string" && out.indexOf(list[i]) < 0) out.push(list[i]);
        }
    }
    return out;
}

function maxNumberMap(a, b) {
    const out = {};
    const maps = [a || {}, b || {}];
    for (let m = 0; m < maps.length; m += 1) {
        const src = maps[m];
        for (const key in src) {
            if (!Object.prototype.hasOwnProperty.call(src, key)) continue;
            const value = src[key];
            if (typeof value !== "number" || !isFinite(value)) continue;
            out[key] = out[key] == null ? value : Math.max(out[key], value);
        }
    }
    return out;
}

function minNumberMap(a, b) {
    const out = {};
    const maps = [a || {}, b || {}];
    for (let m = 0; m < maps.length; m += 1) {
        const src = maps[m];
        for (const key in src) {
            if (!Object.prototype.hasOwnProperty.call(src, key)) continue;
            const value = src[key];
            if (typeof value !== "number" || !isFinite(value) || value <= 0) continue;
            out[key] = out[key] == null ? value : Math.min(out[key], value);
        }
    }
    return out;
}

function mergeSkillMap(a, b) {
    const out = {};
    const maps = [a || {}, b || {}];
    for (let m = 0; m < maps.length; m += 1) {
        const src = maps[m];
        for (const heroId in src) {
            if (!Object.prototype.hasOwnProperty.call(src, heroId)) continue;
            out[heroId] = unionList(out[heroId], src[heroId]);
        }
    }
    return out;
}

/**
 * 云存档合并：进度类取并集（关卡、星级、最佳用时、解锁、成就、升星），
 * 可消耗资源与当日/当周进度取较新一方，避免重复发放。
 */
export function mergeProfiles(local, remote) {
    const a = normalizeProfile(local);
    if (!remote || typeof remote !== "object") return a;
    const b = normalizeProfile(remote);
    const newer = (b.updatedAt || 0) > (a.updatedAt || 0) ? b : a;
    const older = newer === a ? b : a;
    const merged = normalizeProfile(a);
    merged.campaign.unlocked = Math.max(a.campaign.unlocked || 1, b.campaign.unlocked || 1);
    merged.campaign.best = Math.max(a.campaign.best || 0, b.campaign.best || 0);
    merged.campaign.stars = maxNumberMap(a.campaign.stars, b.campaign.stars);
    merged.campaign.bestTime = minNumberMap(a.campaign.bestTime, b.campaign.bestTime);
    merged.cards = unionList(a.cards, b.cards);
    merged.heroSkills = mergeSkillMap(a.heroSkills, b.heroSkills);
    merged.skillLevels = maxNumberMap(a.skillLevels, b.skillLevels);
    merged.talents = maxNumberMap(a.talents, b.talents);
    merged.achievements = maxNumberMap(a.achievements, b.achievements);
    merged.cardStars = maxNumberMap(a.cardStars, b.cardStars);
    merged.starMilestone = Math.max(a.starMilestone || 0, b.starMilestone || 0);
    merged.tutorialDone = !!a.tutorialDone || !!b.tutorialDone;
    merged.selectedHero = Object.assign({}, b.selectedHero, a.selectedHero);
    merged.decks = Object.assign({}, b.decks, a.decks);
    const stats = maxNumberMap(a.stats, b.stats);
    stats.raceWins = unionList(a.stats && a.stats.raceWins, b.stats && b.stats.raceWins);
    merged.stats = Object.assign({}, merged.stats, stats);
    merged.currency = newer.currency;
    merged.royalUntil = Math.max(a.royalUntil || 0, b.royalUntil || 0);
    merged.iapOrders = Object.assign({}, older.iapOrders, newer.iapOrders);
    merged.adClaims = newer.adClaims;
    merged.daily = newer.daily;
    merged.weekly = newer.weekly;
    merged.updatedAt = Math.max(a.updatedAt || 0, b.updatedAt || 0);
    return merged;
}

/** 合并结果落地：写回缓存与本地存档，不刷新 updatedAt。 */
export function applyMergedProfile(profile) {
    cachedProfile = profile;
    saveJson(PROFILE_KEY, profile);
    return cachedProfile;
}

export function resetProfileForDebug() {
    cachedProfile = defaultProfile();
    saveJson(PROFILE_KEY, cachedProfile);
    return cachedProfile;
}

/* ---------------- 英雄选择 ---------------- */

export function ensureHeroSelections(profile, data) {
    if (!data || !data.heroes) return;
    let changed = false;
    for (let i = 0; i < data.races.length; i += 1) {
        const raceId = data.races[i].id;
        const heroes = data.heroesByRace[raceId] || [];
        if (!heroes.length) continue;
        const current = profile.selectedHero[raceId];
        let found = false;
        for (let h = 0; h < heroes.length; h += 1) {
            if (heroes[h].id === current) found = true;
        }
        if (!found) {
            profile.selectedHero[raceId] = heroes[0].id;
            changed = true;
        }
    }
    if (changed) saveProfile(profile);
}

export function getSelectedHeroId(profile, data, raceId) {
    const heroes = data.heroesByRace[raceId] || [];
    if (!heroes.length) return "";
    const current = profile.selectedHero[raceId];
    for (let i = 0; i < heroes.length; i += 1) {
        if (heroes[i].id === current) return current;
    }
    return heroes[0].id;
}

export function selectHero(profile, raceId, heroId) {
    profile.selectedHero[raceId] = heroId;
    saveProfile(profile);
}

/* ---------------- 卡牌解锁 ---------------- */

export function isCardUnlocked(profile, card) {
    if (!card) return false;
    if (!card.unlockCost) return true;
    return profile.cards.indexOf(card.id) >= 0;
}

export function selectableCards(profile, race) {
    const list = [];
    for (let i = 0; i < race.cards.length; i += 1) {
        if (isCardUnlocked(profile, race.cards[i])) list.push(race.cards[i]);
    }
    return list;
}

/* ---------------- 卡组编成 ---------------- */

export const DECK_SIZE = 5;

function cardById(race, cardId) {
    if (!race || !race.cards) return null;
    for (let i = 0; i < race.cards.length; i += 1) {
        if (race.cards[i].id === cardId) return race.cards[i];
    }
    return null;
}

function shuffleCards(list) {
    const out = list.slice();
    for (let i = out.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = out[i];
        out[i] = out[j];
        out[j] = tmp;
    }
    return out;
}

/**
 * 推荐卡组：先保 1 张经济 + 1 张兵营，其余从已解锁卡里随机补齐。
 * 随机而不是固定取前几张，避免部分卡长期无人使用；玩家手动编成后以编成为准。
 */
function defaultDeckIds(race, profile) {
    const unlocked = selectableCards(profile, race);
    const picked = [];
    const pickByKind = function (kind) {
        const pool = [];
        for (let i = 0; i < unlocked.length; i += 1) {
            if (unlocked[i].kind === kind && picked.indexOf(unlocked[i].id) < 0) pool.push(unlocked[i]);
        }
        if (!pool.length) return;
        picked.push(pool[Math.floor(Math.random() * pool.length)].id);
    };
    pickByKind("income");
    pickByKind("producer");
    const rest = shuffleCards(unlocked);
    for (let i = 0; i < rest.length && picked.length < DECK_SIZE; i += 1) {
        if (picked.indexOf(rest[i].id) < 0) picked.push(rest[i].id);
    }
    return picked;
}

/** 编成槽位：A / B 两套预设，按种族记忆当前使用哪一套。 */
export function deckSlots() {
    return ["A", "B"];
}

export function deckSlot(profile, raceId) {
    const entry = profile.decks ? profile.decks[raceId] : null;
    return entry && entry.slot === "B" ? "B" : "A";
}

export function deckSizeLimit(profile, race) {
    const unlocked = selectableCards(profile, race);
    return Math.min(DECK_SIZE, unlocked.length);
}

export function deckIds(profile, race, slot) {
    const key = slot || deckSlot(profile, race.id);
    const entry = profile.decks ? profile.decks[race.id] : null;
    const limit = deckSizeLimit(profile, race);
    const unlocked = selectableCards(profile, race);
    const allowed = {};
    for (let i = 0; i < unlocked.length; i += 1) allowed[unlocked[i].id] = true;
    const saved = entry && Array.isArray(entry[key]) ? entry[key] : [];
    const ids = [];
    for (let i = 0; i < saved.length && ids.length < limit; i += 1) {
        if (allowed[saved[i]] && ids.indexOf(saved[i]) < 0) ids.push(saved[i]);
    }
    if (ids.length < limit) {
        const fallback = defaultDeckIds(race, profile);
        for (let i = 0; i < fallback.length && ids.length < limit; i += 1) {
            if (ids.indexOf(fallback[i]) < 0) ids.push(fallback[i]);
        }
    }
    return ids;
}

export function deckCards(profile, race, slot) {
    const ids = deckIds(profile, race, slot);
    const cards = [];
    for (let i = 0; i < ids.length; i += 1) {
        const card = cardById(race, ids[i]);
        if (card) cards.push(card);
    }
    return cards;
}

export function validateDeck(profile, race, cardIds) {
    const limit = deckSizeLimit(profile, race);
    const ids = Array.isArray(cardIds) ? cardIds : [];
    if (ids.length !== limit) return { ok: false, reason: "卡组需要 " + limit + " 张卡" };
    let income = 0;
    let producer = 0;
    for (let i = 0; i < ids.length; i += 1) {
        const card = cardById(race, ids[i]);
        if (!card) return { ok: false, reason: "卡组里有不存在的卡" };
        if (card.kind === "income") income += 1;
        if (card.kind === "producer") producer += 1;
    }
    if (limit >= DECK_SIZE) {
        if (!income) return { ok: false, reason: "至少带 1 张经济卡" };
        if (!producer) return { ok: false, reason: "至少带 1 张兵营卡" };
    } else if (!income && !producer) {
        return { ok: false, reason: "解锁更多卡牌后再调整编成" };
    }
    return { ok: true, reason: "" };
}

export function setDeckSlot(profile, raceId, slot) {
    if (!profile.decks) profile.decks = {};
    if (!profile.decks[raceId]) profile.decks[raceId] = { slot: "A" };
    profile.decks[raceId].slot = slot === "B" ? "B" : "A";
    saveProfile(profile);
    return profile.decks[raceId].slot;
}

export function setDeck(profile, raceId, slot, cardIds) {
    if (!profile.decks) profile.decks = {};
    if (!profile.decks[raceId]) profile.decks[raceId] = { slot: "A" };
    const key = slot === "B" ? "B" : "A";
    profile.decks[raceId][key] = Array.isArray(cardIds) ? cardIds.slice() : [];
    saveProfile(profile);
    return profile.decks[raceId][key];
}

/* ---------------- 卡牌升星 ---------------- */

export function cardStarRules(meta) {
    const conf = (meta && meta.cardStarRules) || {};
    const num = function (value, fallback) {
        return typeof value === "number" && isFinite(value) ? value : fallback;
    };
    return {
        max: Math.max(2, Math.min(3, safeInt(conf.max, 3))),
        hpStep: num(conf.hpStep, 0.08),
        buildStep: num(conf.buildStep, 0.03),
        hpCapPerCard: num(conf.hpCapPerCard, 0.16),
        powerStep: num(conf.powerStep, 0.12),
        powerCapPerCard: num(conf.powerCapPerCard, 0.24),
        cost1: safeInt(conf.cost1, 300),
        cost2: safeInt(conf.cost2, 600),
    };
}

export function cardStar(profile, cardId) {
    if (!profile.cardStars) return 1;
    return Math.max(1, Math.min(3, safeInt(profile.cardStars[cardId], 1)));
}

export function cardStarNextCost(profile, meta, cardId) {
    const rules = cardStarRules(meta);
    const star = cardStar(profile, cardId);
    if (star >= rules.max) return null;
    return star === 1 ? rules.cost1 : rules.cost2;
}

export function upgradeCardStar(profile, meta, cardId) {
    const cost = cardStarNextCost(profile, meta, cardId);
    if (cost === null) return { ok: false, reason: "这张卡已经满星" };
    if (profile.currency < cost) return { ok: false, reason: "战功不足，还差 " + (cost - profile.currency) };
    profile.currency -= cost;
    if (!profile.cardStars) profile.cardStars = {};
    profile.cardStars[cardId] = cardStar(profile, cardId) + 1;
    saveProfile(profile);
    return { ok: true, star: profile.cardStars[cardId], cost: cost };
}

/** 星级加成：每星建筑生命 +8%、建造时间 -3%，单卡生命加成封顶 +16%。 */
export function cardStarBonus(profile, meta) {
    const rules = cardStarRules(meta);
    const map = {};
    if (!profile.cardStars) return map;
    for (const cardId in profile.cardStars) {
        if (!Object.prototype.hasOwnProperty.call(profile.cardStars, cardId)) continue;
        const star = cardStar(profile, cardId);
        if (star <= 1) continue;
        const steps = star - 1;
        map[cardId] = {
            hpMul: 1 + Math.min(rules.hpCapPerCard, rules.hpStep * steps),
            buildMul: Math.max(0.6, 1 - rules.buildStep * steps),
            // 法术卡没有生命与建造时间，升星改提升威力（伤害、召唤数量、增益强度）。
            powerMul: 1 + Math.min(rules.powerCapPerCard, rules.powerStep * steps),
        };
    }
    return map;
}

/** 可升星的卡：全部卡牌。建筑类提升生命与建造速度，法术类提升威力。 */
export function starUpgradeCards(data) {
    const list = [];
    for (let r = 0; r < data.races.length; r += 1) {
        const race = data.races[r];
        for (let c = 0; c < race.cards.length; c += 1) {
            list.push({ race: race, card: race.cards[c] });
        }
    }
    return list;
}

export function unlockCard(profile, card) {
    if (!card || !card.unlockCost) return { ok: false, reason: "该卡牌无需解锁" };
    if (isCardUnlocked(profile, card)) return { ok: false, reason: "已经解锁" };
    const cost = safeInt(card.unlockCost, 0);
    if (profile.currency < cost) return { ok: false, reason: "战功不足" };
    profile.currency -= cost;
    profile.cards.push(card.id);
    saveProfile(profile);
    return { ok: true, cost: cost };
}

/* ---------------- 天赋 ---------------- */

export function talentLevel(profile, talentId) {
    return safeInt(profile.talents[talentId], 0);
}

export function talentNextCost(profile, meta, talentId) {
    const list = (meta && meta.talents) || [];
    for (let i = 0; i < list.length; i += 1) {
        if (list[i].id !== talentId) continue;
        const level = talentLevel(profile, talentId);
        const max = safeInt(list[i].maxLevel, 1);
        if (level >= max) return null;
        return safeInt(list[i].costBase, 0) + safeInt(list[i].costStep, 0) * level;
    }
    return null;
}

export function buyTalent(profile, meta, talentId) {
    const list = (meta && meta.talents) || [];
    let node = null;
    for (let i = 0; i < list.length; i += 1) {
        if (list[i].id === talentId) node = list[i];
    }
    if (!node) return { ok: false, reason: "未知天赋" };
    const level = talentLevel(profile, talentId);
    const max = safeInt(node.maxLevel, 1);
    if (level >= max) return { ok: false, reason: "已达到最高等级" };
    const cost = safeInt(node.costBase, 0) + safeInt(node.costStep, 0) * level;
    if (profile.currency < cost) return { ok: false, reason: "战功不足" };
    profile.currency -= cost;
    profile.talents[talentId] = level + 1;
    if (level + 1 >= max) profile.stats.talentMaxed = 1;
    saveProfile(profile);
    return { ok: true, cost: cost, level: level + 1 };
}

/* ---------------- 英雄技能 ---------------- */

export function isSkillUnlocked(profile, hero, skill) {
    if (!hero || !skill) return false;
    if (skill.default) return true;
    const list = profile.heroSkills[hero.id] || [];
    return list.indexOf(skill.id) >= 0;
}

export function heroSkillLevel(profile, hero, skill) {
    if (!isSkillUnlocked(profile, hero, skill)) return 0;
    const key = hero.id + ":" + skill.id;
    const stored = safeInt(profile.skillLevels[key], 0);
    if (stored > 0) return stored;
    return 1;
}

export function heroSkillNextCost(profile, meta, hero, skill) {
    if (!isSkillUnlocked(profile, hero, skill)) {
        return safeInt(skill.unlockCost, 200);
    }
    const level = heroSkillLevel(profile, hero, skill);
    const conf = (meta && meta.skillUpgrade) || {};
    const max = safeInt(conf.maxLevel, 3);
    if (level >= max) return null;
    return safeInt(conf.costBase, 150) + safeInt(conf.costStep, 90) * (level - 1);
}

export function buyHeroSkill(profile, meta, hero, skill) {
    const unlocked = isSkillUnlocked(profile, hero, skill);
    const cost = heroSkillNextCost(profile, meta, hero, skill);
    if (cost === null) return { ok: false, reason: "技能已满级" };
    if (profile.currency < cost) return { ok: false, reason: "战功不足" };
    profile.currency -= cost;
    const key = hero.id + ":" + skill.id;
    if (!unlocked) {
        if (!profile.heroSkills[hero.id]) profile.heroSkills[hero.id] = [];
        profile.heroSkills[hero.id].push(skill.id);
        profile.skillLevels[key] = 1;
        saveProfile(profile);
        return { ok: true, unlocked: true, cost: cost, level: 1 };
    }
    const level = heroSkillLevel(profile, hero, skill) + 1;
    profile.skillLevels[key] = level;
    saveProfile(profile);
    return { ok: true, unlocked: false, cost: cost, level: level };
}

export function ownedHeroSkills(profile, hero) {
    const result = [];
    if (!hero) return result;
    for (let i = 0; i < hero.skills.length; i += 1) {
        const skill = hero.skills[i];
        if (!isSkillUnlocked(profile, hero, skill)) continue;
        result.push(Object.assign({}, skill, { level: heroSkillLevel(profile, hero, skill) }));
    }
    return result;
}

/* ---------------- 加成计算 ---------------- */

export function emptyModifiers() {
    return {
        incomeMul: 1,
        buildTimeMul: 1,
        baseHpMul: 1,
        unitHpMul: 1,
        unitDmgMul: 1,
        heroHpMul: 1,
        heroDmgMul: 1,
        towerDmgMul: 1,
        spawnRateMul: 1,
        startGold: 0,
        currencyMul: 1,
    };
}

function applyEffect(mods, effect) {
    if (!effect) return;
    if (effect.incomeMul) mods.incomeMul += effect.incomeMul;
    if (effect.buildSpeed) mods.buildTimeMul *= 1 / (1 + effect.buildSpeed);
    if (effect.baseHp) mods.baseHpMul += effect.baseHp;
    if (effect.unitHp) mods.unitHpMul += effect.unitHp;
    if (effect.unitDmg) mods.unitDmgMul += effect.unitDmg;
    if (effect.heroHp) mods.heroHpMul += effect.heroHp;
    if (effect.heroDmg) mods.heroDmgMul += effect.heroDmg;
    if (effect.towerDmg) mods.towerDmgMul += effect.towerDmg;
    if (effect.spawnSpeed) mods.spawnRateMul += effect.spawnSpeed;
    if (effect.startGold) mods.startGold += effect.startGold;
    if (effect.currencyMul) mods.currencyMul += effect.currencyMul;
}

export function computeModifiers(profile, meta, buffDefs) {
    const mods = emptyModifiers();
    const talents = (meta && meta.talents) || [];
    for (let i = 0; i < talents.length; i += 1) {
        const node = talents[i];
        const level = talentLevel(profile, node.id);
        for (let l = 0; l < level; l += 1) applyEffect(mods, node.effect);
    }
    const buffs = buffDefs || [];
    for (let i = 0; i < buffs.length; i += 1) applyEffect(mods, buffs[i].effect);
    if (mods.buildTimeMul < 0.4) mods.buildTimeMul = 0.4;
    if (mods.baseHpMul < 0.1) mods.baseHpMul = 0.1;
    if (mods.unitHpMul < 0.1) mods.unitHpMul = 0.1;
    if (mods.unitDmgMul < 0.1) mods.unitDmgMul = 0.1;
    if (mods.heroHpMul < 0.1) mods.heroHpMul = 0.1;
    if (mods.heroDmgMul < 0.1) mods.heroDmgMul = 0.1;
    if (mods.towerDmgMul < 0.1) mods.towerDmgMul = 0.1;
    if (mods.spawnRateMul < 0.2) mods.spawnRateMul = 0.2;
    return mods;
}

export function currencyMultiplier(profile, meta) {
    return computeModifiers(profile, meta, []).currencyMul;
}

/* ---------------- 战功与主线进度 ---------------- */

export function computeReward(profile, meta, mode, summary) {
    const conf = (meta && meta.rewards && meta.rewards[mode]) || { victory: 40, defeat: 10, perKill: 1, perMinute: 1, firstClear: 0 };
    const info = summary || {};
    let amount = 0;
    if (info.baseCurrency != null) amount += Math.max(0, info.baseCurrency);
    else amount += info.victory ? conf.victory : conf.defeat;
    amount += Math.max(0, info.kills || 0) * (conf.perKill || 0);
    amount += (Math.max(0, info.elapsed || 0) / 60) * (conf.perMinute || 0);
    if (info.firstClear) {
        amount += info.firstClearBonus != null ? Math.max(0, info.firstClearBonus) : (conf.firstClear || 0);
    }
    const mods = computeModifiers(profile, meta, []);
    amount = Math.round(amount * mods.currencyMul);
    if (royalActive(profile)) amount = Math.round(amount * ROYAL_BONUS);
    if (amount < 1) amount = 1;
    return { amount: amount, base: info.baseCurrency != null ? info.baseCurrency : (info.victory ? conf.victory : conf.defeat) };
}

export function grantCurrency(profile, amount) {
    profile.currency = safeInt(profile.currency, 0) + Math.max(0, Math.floor(amount));
    saveProfile(profile);
    return profile.currency;
}

export function recordCampaignVictory(profile, level) {
    const lv = Math.max(1, Math.floor(level));
    const firstClear = lv > profile.campaign.best;
    if (firstClear) profile.campaign.best = lv;
    if (lv + 1 > profile.campaign.unlocked) profile.campaign.unlocked = lv + 1;
    saveProfile(profile);
    return firstClear;
}

export function campaignStartLevels(profile) {
    const unlocked = Math.max(1, Math.floor(profile.campaign.unlocked || 1));
    const set = {};
    set[1] = true;
    set[unlocked] = true;
    for (let lv = 5; lv <= unlocked; lv += 5) set[lv] = true;
    return Object.keys(set)
        .map(function (value) { return parseInt(value, 10); })
        .sort(function (a, b) { return a - b; });
}

export function buffsNeededForLevel(level) {
    return Math.max(0, Math.floor(Math.max(1, level) / 5));
}

export function markTutorialDone(profile) {
    if (!profile.tutorialDone) {
        profile.tutorialDone = true;
        saveProfile(profile);
    }
}

/* ---------------- 内购订单与广告奖励 ---------------- */

export const ROYAL_BONUS = 1.25;
export const AD_DAILY_LIMIT = 6;
export const AD_REWARD = 80;

export function royalActive(profile) {
    return !!profile && safeInt(profile.royalUntil, 0) > Date.now();
}

export function royalRemainingDays(profile) {
    const left = safeInt(profile.royalUntil, 0) - Date.now();
    if (left <= 0) return 0;
    return Math.max(1, Math.ceil(left / 86400000));
}

function localDayKey() {
    const now = new Date();
    const month = now.getMonth() + 1;
    const day = now.getDate();
    return now.getFullYear() + "-" + (month < 10 ? "0" : "") + month + "-" + (day < 10 ? "0" : "") + day;
}

export function adDailyRemaining(profile, limit) {
    const max = safeInt(limit != null ? limit : AD_DAILY_LIMIT, AD_DAILY_LIMIT);
    if (!profile.adClaims || profile.adClaims.day !== localDayKey()) return max;
    return Math.max(0, max - safeInt(profile.adClaims.count, 0));
}

export function grantAdWarMerit(profile, amount, limit) {
    const max = safeInt(limit != null ? limit : AD_DAILY_LIMIT, AD_DAILY_LIMIT);
    if (adDailyRemaining(profile, max) <= 0) {
        return { ok: false, reason: "今日广告奖励次数已用完，明天再来" };
    }
    const day = localDayKey();
    if (!profile.adClaims || profile.adClaims.day !== day) {
        profile.adClaims = { day: day, count: 0 };
    }
    const gain = Math.max(1, Math.floor(amount || AD_REWARD));
    profile.adClaims.count += 1;
    profile.currency = safeInt(profile.currency, 0) + gain;
    saveProfile(profile);
    return { ok: true, amount: gain, remaining: adDailyRemaining(profile, max) };
}

/**
 * 应用一次已由服务器确认到账的内购订单。
 * 同一 cpOrderId 只写入一次；权益有效期以服务器返回的 expiresAt 为准。
 */
export function applyIapPurchase(profile, purchase, catalogItem) {
    const order = purchase && purchase.order;
    if (!order || !order.cpOrderId) return { applied: false, warMerit: 0, royalUntil: 0 };
    if (profile.iapOrders[order.cpOrderId]) return { applied: false, warMerit: 0, royalUntil: 0 };
    let warMerit = 0;
    let royalUntil = 0;
    const rewards = (catalogItem && catalogItem.rewards) || [];
    for (let i = 0; i < rewards.length; i += 1) {
        const reward = rewards[i];
        if (!reward) continue;
        if (reward.kind === "currency" && reward.key === "war_merit") {
            warMerit += safeInt(reward.amount, 0);
        }
        if (reward.kind === "entitlement" && reward.key === "royal_month") {
            const now = Date.now();
            const duration = safeInt(reward.durationSeconds, 0) * 1000;
            royalUntil = Math.max(royalUntil, now + (duration || 30 * 86400000));
        }
    }
    const assets = purchase.assets && Array.isArray(purchase.assets.items) ? purchase.assets.items : [];
    for (let i = 0; i < assets.length; i += 1) {
        const asset = assets[i];
        if (asset && asset.kind === "entitlement" && asset.key === "royal_month" && asset.expiresAt) {
            royalUntil = Math.max(royalUntil, safeInt(asset.expiresAt, 0) * 1000);
        }
    }
    if (warMerit > 0) profile.currency = safeInt(profile.currency, 0) + warMerit;
    if (royalUntil > 0) profile.royalUntil = Math.max(safeInt(profile.royalUntil, 0), royalUntil);
    profile.iapOrders[order.cpOrderId] = Date.now();
    saveProfile(profile);
    return { applied: true, warMerit: warMerit, royalUntil: profile.royalUntil };
}

/** 从服务器资产同步月俸权益，服务器到期时间优先。 */
export function syncRoyalEntitlement(profile, assets) {
    const items = assets && Array.isArray(assets.items) ? assets.items : [];
    let next = 0;
    for (let i = 0; i < items.length; i += 1) {
        const asset = items[i];
        if (asset && asset.kind === "entitlement" && asset.key === "royal_month" && asset.expiresAt) {
            next = Math.max(next, safeInt(asset.expiresAt, 0) * 1000);
        }
    }
    if (next > safeInt(profile.royalUntil, 0)) {
        profile.royalUntil = next;
        saveProfile(profile);
        return true;
    }
    return false;
}

/* ---------------- 星级评价与最佳记录 ---------------- */

export function starRules(meta) {
    const conf = (meta && meta.starRules) || {};
    const hpTwo = Number(conf.hpTwo);
    const hpThree = Number(conf.hpThree);
    return {
        timeBaseSec: safeInt(conf.timeBaseSec, 240),
        timePerLevelSec: safeInt(conf.timePerLevelSec, 6),
        hpTwo: isFinite(hpTwo) ? Math.min(1, Math.max(0.05, hpTwo)) : 0.5,
        hpThree: isFinite(hpThree) ? Math.min(1, Math.max(0.05, hpThree)) : 0.75,
        meritPerStar: safeInt(conf.meritPerStar, 15),
        milestones: Array.isArray(conf.milestones) ? conf.milestones : [],
    };
}

export function starTargetSeconds(meta, level) {
    const rules = starRules(meta);
    const lv = Math.max(1, Math.floor(level || 1));
    return rules.timeBaseSec + lv * rules.timePerLevelSec;
}

export function evaluateStars(meta, summary) {
    const rules = starRules(meta);
    const info = summary || {};
    const targetSec = starTargetSeconds(meta, info.level);
    if (!info.victory) return { stars: 0, targetSec: targetSec, hpRatio: 0 };
    const hpRatio = info.maxHp > 0 ? Math.max(0, Math.min(1, (info.hp || 0) / info.maxHp)) : 1;
    let stars = 1;
    if (hpRatio >= rules.hpTwo) stars = 2;
    if (hpRatio >= rules.hpThree && (info.elapsed || 0) <= targetSec) stars = 3;
    return { stars: stars, targetSec: targetSec, hpRatio: hpRatio };
}

/** 主线各关最佳用时的总和（秒），用于排行榜用时成绩。 */
export function campaignBestTimeTotal(profile) {
    const map = (profile.campaign && profile.campaign.bestTime) || {};
    let seconds = 0;
    let cleared = 0;
    for (const key in map) {
        if (!Object.prototype.hasOwnProperty.call(map, key)) continue;
        const value = map[key];
        if (typeof value === "number" && value > 0) {
            seconds += value;
            cleared += 1;
        }
    }
    return { seconds: seconds, cleared: cleared };
}

export function starRecord(profile, level) {
    const key = String(Math.max(1, Math.floor(level || 1)));
    return {
        stars: safeInt(profile.campaign.stars[key], 0),
        bestTime: safeInt(profile.campaign.bestTime[key], 0),
    };
}

export function totalStars(profile) {
    let total = 0;
    for (const key in profile.campaign.stars) {
        if (Object.prototype.hasOwnProperty.call(profile.campaign.stars, key)) {
            total += safeInt(profile.campaign.stars[key], 0);
        }
    }
    return total;
}

export function derivedStat(profile, stat) {
    if (!profile || !stat) return 0;
    if (stat === "stars") return totalStars(profile);
    if (stat === "cards") return profile.cards.length;
    if (stat === "campaignBest") return safeInt(profile.campaign.best, 0);
    if (stat === "raceWins") return profile.stats.raceWins.length;
    return safeInt(profile.stats[stat], 0);
}

export function checkAchievements(profile, meta) {
    const list = (meta && meta.achievements) || [];
    const unlocked = [];
    for (let i = 0; i < list.length; i += 1) {
        const def = list[i];
        if (!def || !def.id || profile.achievements[def.id]) continue;
        const value = derivedStat(profile, def.stat);
        if (value < safeInt(def.goal, 1)) continue;
        profile.achievements[def.id] = 1;
        const reward = safeInt(def.reward, 0);
        if (reward > 0) profile.currency = safeInt(profile.currency, 0) + reward;
        unlocked.push({
            id: def.id,
            name: def.name || def.id,
            icon: def.icon || "🏅",
            reward: reward,
        });
    }
    return unlocked;
}

export function achievementState(profile, meta) {
    const list = (meta && meta.achievements) || [];
    const result = [];
    for (let i = 0; i < list.length; i += 1) {
        const def = list[i];
        if (!def || !def.id) continue;
        const goal = safeInt(def.goal, 1);
        result.push({
            id: def.id,
            name: def.name || def.id,
            icon: def.icon || "🏅",
            desc: def.desc || "",
            goal: goal,
            value: Math.min(goal, derivedStat(profile, def.stat)),
            reward: safeInt(def.reward, 0),
            done: !!profile.achievements[def.id],
        });
    }
    return result;
}

/* ---------------- 每日与每周任务 ---------------- */

function ensureDaily(profile) {
    const day = localDayKey();
    if (!profile.daily || profile.daily.day !== day) {
        profile.daily = { day: day, counts: {}, claimed: {} };
    }
    return profile.daily;
}

function localWeekKey() {
    const now = new Date();
    const diff = (now.getDay() + 6) % 7;
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - diff);
    const month = start.getMonth() + 1;
    const date = start.getDate();
    return (
        start.getFullYear() +
        "-" +
        (month < 10 ? "0" : "") + month +
        "-" +
        (date < 10 ? "0" : "") + date
    );
}

export function dailyTaskState(profile, meta) {
    const daily = ensureDaily(profile);
    const tasks = (meta && meta.dailyTasks) || [];
    const result = [];
    for (let i = 0; i < tasks.length; i += 1) {
        const def = tasks[i];
        if (!def || !def.id) continue;
        const goal = safeInt(def.goal, 1);
        const count = Math.min(goal, safeInt(daily.counts[def.id], 0));
        result.push({
            id: def.id,
            name: def.name || def.id,
            icon: def.icon || "🎯",
            goal: goal,
            count: count,
            reward: safeInt(def.reward, 0),
            done: count >= goal,
            claimed: !!daily.claimed[def.id],
        });
    }
    return result;
}

export function addDailyProgress(profile, meta, event, amount) {
    const tasks = (meta && meta.dailyTasks) || [];
    const gain = Math.max(0, Math.floor(amount || 0));
    const finished = [];
    if (!event || gain <= 0 || !tasks.length) return finished;
    const daily = ensureDaily(profile);
    for (let i = 0; i < tasks.length; i += 1) {
        const def = tasks[i];
        if (!def || !def.id || def.event !== event) continue;
        const goal = safeInt(def.goal, 1);
        const prev = safeInt(daily.counts[def.id], 0);
        if (prev >= goal) continue;
        const next = Math.min(goal, prev + gain);
        daily.counts[def.id] = next;
        if (next >= goal && !daily.claimed[def.id]) {
            daily.claimed[def.id] = 1;
            const reward = safeInt(def.reward, 0);
            if (reward > 0) profile.currency = safeInt(profile.currency, 0) + reward;
            finished.push({ id: def.id, name: def.name || def.id, reward: reward });
        }
    }
    return finished;
}

export function weeklyTaskState(profile, meta) {
    const conf = (meta && meta.weeklyTask) || {};
    const week = localWeekKey();
    if (!profile.weekly || profile.weekly.week !== week) {
        profile.weekly = { week: week, count: 0, claimed: false };
    }
    const goal = safeInt(conf.goal, 10);
    const count = Math.min(goal, safeInt(profile.weekly.count, 0));
    return {
        id: conf.id || "weekly",
        name: conf.name || "本周任务",
        icon: conf.icon || "🗓️",
        goal: goal,
        count: count,
        reward: safeInt(conf.reward, 0),
        done: count >= goal,
        claimed: !!profile.weekly.claimed,
    };
}

export function addWeeklyProgress(profile, meta, event, amount) {
    const conf = (meta && meta.weeklyTask) || {};
    if (!conf.id || conf.event !== event) return null;
    const state = weeklyTaskState(profile, meta);
    if (state.claimed) return null;
    const gain = Math.max(0, Math.floor(amount || 0));
    if (gain <= 0) return null;
    const next = Math.min(state.goal, state.count + gain);
    profile.weekly.count = next;
    if (next >= state.goal && !profile.weekly.claimed) {
        profile.weekly.claimed = true;
        const reward = safeInt(conf.reward, 0);
        if (reward > 0) profile.currency = safeInt(profile.currency, 0) + reward;
        return { id: state.id, name: state.name, reward: reward };
    }
    return null;
}

export function recordBattle(profile, meta, info) {
    const data = info || {};
    const stats = profile.stats;
    const rules = starRules(meta);
    const isRated = data.mode === "campaign" && (data.level || 0) > 0;
    const starInfo = evaluateStars(meta, {
        victory: !!data.victory,
        level: data.level || 0,
        elapsed: data.elapsed || 0,
        hp: data.hp || 0,
        maxHp: data.maxHp || 0,
    });
    if (!isRated) starInfo.stars = 0;

    stats.battles += 1;
    stats.totalSeconds = (stats.totalSeconds || 0) + Math.max(0, Math.round(data.elapsed || 0));
    if (data.victory) stats.wins += 1;
    else stats.losses += 1;
    if ((data.kills || 0) > stats.bestKills) stats.bestKills = safeInt(data.kills, 0);
    if (data.victory && (data.losses || 0) === 0) stats.noLossWins += 1;
    if (data.victory && !data.heroModeUsed) stats.noHeroWins += 1;
    if (data.victory && starInfo.hpRatio < 0.2) stats.clutchWins += 1;
    if (data.victory && (data.elapsed || 0) > 0 && data.elapsed <= 180) stats.fastWins += 1;
    if ((data.heroLevel || 0) > stats.heroLevelMax) stats.heroLevelMax = safeInt(data.heroLevel, 0);
    if (data.victory && data.raceId && stats.raceWins.indexOf(data.raceId) < 0) {
        stats.raceWins.push(data.raceId);
    }

    let starGain = 0;
    let starMerit = 0;
    let milestone = null;
    let bestTime = 0;
    let newRecord = false;
    if (data.mode === "campaign" && (data.level || 0) > 0) {
        const key = String(Math.floor(data.level));
        const prevStars = safeInt(profile.campaign.stars[key], 0);
        if (starInfo.stars > prevStars) {
            profile.campaign.stars[key] = starInfo.stars;
            starGain = starInfo.stars - prevStars;
            starMerit = starGain * rules.meritPerStar;
            if (starMerit > 0) profile.currency = safeInt(profile.currency, 0) + starMerit;
        }
        const prevTime = safeInt(profile.campaign.bestTime[key], 0);
        if (data.victory && (prevTime === 0 || (data.elapsed || 0) < prevTime)) {
            profile.campaign.bestTime[key] = Math.max(1, Math.round(data.elapsed || 0));
            bestTime = profile.campaign.bestTime[key];
            newRecord = prevTime > 0;
        }
        if (data.victory && data.level > safeInt(profile.campaign.best, 0)) {
            profile.campaign.best = data.level;
        }
        if (data.endless && data.level > safeInt(stats.endlessBest, 0)) {
            stats.endlessBest = data.level;
        }
        const total = totalStars(profile);
        const claimed = safeInt(profile.starMilestone, 0);
        for (let i = 0; i < rules.milestones.length; i += 1) {
            const node = rules.milestones[i];
            const need = safeInt(node.stars, 1);
            if (need <= claimed || total < need) continue;
            const reward = safeInt(node.reward, 0);
            if (reward > 0) profile.currency = safeInt(profile.currency, 0) + reward;
            profile.starMilestone = need;
            milestone = { stars: need, reward: reward };
        }
    }

    const daily = [];
    if (data.mode === "campaign" && data.victory) {
        daily.push.apply(daily, addDailyProgress(profile, meta, "campaign_win", 1));
    }
    daily.push.apply(daily, addDailyProgress(profile, meta, "battle_finished", 1));
    daily.push.apply(daily, addDailyProgress(profile, meta, "skill_used", data.skillUses || 0));
    const weekly = addWeeklyProgress(profile, meta, "battle_finished", 1);
    const achievements = checkAchievements(profile, meta);
    saveProfile(profile);
    return {
        stars: starInfo.stars,
        hpRatio: starInfo.hpRatio,
        targetSec: starInfo.targetSec,
        starGain: starGain,
        starMerit: starMerit,
        milestone: milestone,
        bestTime: bestTime,
        newRecord: newRecord,
        daily: daily,
        weekly: weekly,
        achievements: achievements,
        totalStars: totalStars(profile),
    };
}

export function recordAdWatched(profile, meta) {
    profile.stats.adsWatched = safeInt(profile.stats.adsWatched, 0) + 1;
    const achievements = checkAchievements(profile, meta);
    saveProfile(profile);
    return achievements;
}
