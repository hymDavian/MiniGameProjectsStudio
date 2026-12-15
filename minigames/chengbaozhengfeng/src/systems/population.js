/**
 * 人口上限：主城提供基础人口，经济建筑按等级提供人口，造兵建筑按类型占用人口。
 * 只统计存活建筑；经济建筑被摧毁后上限下降，但不反向拆除已有造兵建筑。
 */
function cardForBuilding(world, building) {
    if (building && building.card) return building.card;
    const race = building && building.team === "player" ? world && world.race : world && world.enemyRace;
    const cards = race && Array.isArray(race.cards) ? race.cards : [];
    for (let i = 0; i < cards.length; i += 1) {
        if (cards[i].id === building.cardId) return cards[i];
    }
    return null;
}

export function getPopulation(world, team) {
    let used = 0;
    const base = world && Number.isFinite(world.basePopulation) ? world.basePopulation : 20;
    let cap = Math.max(0, base);
    const buildings = world && Array.isArray(world.buildings) ? world.buildings : [];
    for (let i = 0; i < buildings.length; i += 1) {
        const building = buildings[i];
        if (!building || building.dead || building.team !== team) continue;
        const card = cardForBuilding(world, building);
        if (!card) continue;
        if (card.kind === "producer") {
            used += Math.max(0, card.popCost || 0);
        } else if (card.kind === "income") {
            const level = Math.max(1, Math.round(building.level || 1));
            cap += Math.max(0, card.popPerLevel || 0) * level;
        }
    }
    return { used: used, cap: cap, free: Math.max(0, cap - used), full: used >= cap };
}

export function cardPopCost(card) {
    return card && card.kind === "producer" ? Math.max(0, card.popCost || 0) : 0;
}

export function canPlacePopulation(world, team, card) {
    const cost = cardPopCost(card);
    if (cost <= 0) return { ok: true, reason: "", used: 0, cap: 0, cost: 0 };
    const population = getPopulation(world, team);
    if (population.used + cost <= population.cap) {
        return { ok: true, reason: "", used: population.used, cap: population.cap, cost: cost };
    }
    return {
        ok: false,
        reason: "人口不足：先建造或升级经济建筑提升人口上限",
        used: population.used,
        cap: population.cap,
        cost: cost,
    };
}
