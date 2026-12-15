/**
 * 静态数据加载：种族、卡牌、英雄、主线关卡包与地图全部来自 public/data 下的 JSON。
 * 新增地图、英雄或关卡时只需添加 JSON 并登记，不改战斗代码。
 * 加载完成后叠加 src/config/game.json 中的可调平衡值。
 */
import { applyBalanceToGameData } from "../config/balance.js";

function dataUrl(path) {
    return new URL(path, document.baseURI).href;
}

async function fetchJson(path) {
    const response = await fetch(dataUrl(path), { cache: "no-store" });
    if (!response.ok) {
        throw new Error("数据加载失败：" + path + "（HTTP " + response.status + "）");
    }
    return response.json();
}

export async function loadGameData() {
    const racesFile = await fetchJson("data/races.json");
    const mapIndex = await fetchJson("data/maps/index.json");
    const heroesFile = await fetchJson("data/heroes.json");
    const campaignFile = await fetchJson("data/campaign.json");
    const metaFile = await fetchJson("data/progression.json");
    const races = Array.isArray(racesFile.races) ? racesFile.races : [];
    if (!races.length) throw new Error("种族数据为空");
    const entries = Array.isArray(mapIndex.maps) ? mapIndex.maps : [];
    if (!entries.length) throw new Error("地图索引为空");
    const maps = await Promise.all(
        entries.map(async function (entry) {
            const map = await fetchJson("data/maps/" + entry.file);
            const merged = Object.assign({}, entry, map, {
                accent: entry.accent || (map.theme ? map.theme.boundaryPlayer : "#e3b75f"),
                tag: entry.tag || "单路",
            });
            if (!Array.isArray(merged.lanes)) {
                merged.lanes = merged.lane ? [merged.lane] : [];
            }
            return merged;
        })
    );
    const racesById = {};
    for (let i = 0; i < races.length; i += 1) {
        const race = races[i];
        racesById[race.id] = race;
        if (!race.rival || !racesById[race.rival]) {
            for (let j = 0; j < races.length; j += 1) {
                if (races[j].id !== race.id) {
                    race.rival = races[j].id;
                    break;
                }
            }
        }
    }
    const mapsById = {};
    for (let i = 0; i < maps.length; i += 1) mapsById[maps[i].id] = maps[i];

    const heroes = Array.isArray(heroesFile.heroes) ? heroesFile.heroes : [];
    const heroesById = {};
    const heroesByRace = {};
    for (let i = 0; i < heroes.length; i += 1) {
        const hero = heroes[i];
        if (!hero.raceId || !racesById[hero.raceId]) continue;
        heroesById[hero.id] = hero;
        if (!heroesByRace[hero.raceId]) heroesByRace[hero.raceId] = [];
        heroesByRace[hero.raceId].push(hero);
    }

    return applyBalanceToGameData({
        races: races,
        racesById: racesById,
        maps: maps,
        mapsById: mapsById,
        heroes: heroes,
        heroesById: heroesById,
        heroesByRace: heroesByRace,
        heroLeveling: heroesFile.leveling || {},
        campaign: campaignFile,
        meta: metaFile,
        handSize: racesFile.handSize || 4,
        startGold: racesFile.startGold || 14,
        baseIncomePerSec: racesFile.baseIncomePerSec || 1.25,
    });
}
