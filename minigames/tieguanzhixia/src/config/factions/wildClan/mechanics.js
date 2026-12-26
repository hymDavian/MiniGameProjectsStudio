/** 荒野氏族招牌机制数值（图腾 / 猎食）；具体表现见 factionTotems / factionHunt。 */
export const TOTEM_RULES = {
    maxActive: 4,
    maxPerShaman: 2,
    hp: 280,
    radius: 22,
    healRadius: 170,
    healAmount: 11,
    healInterval: 1.8,
    placeCooldown: 12,
    manualCost: { gold: 18, wood: 28 },
    shamanAuto: {
        laySeconds: 2.6,
        interval: 14,
        cost: { gold: 12, wood: 20 },
    },
};

export const HUNT_RULES = {
    foodPerKill: 3,
    foodPerNeutral: 5,
    heroHealRatio: 0.04,
    maxFoodPerKill: 10,
};