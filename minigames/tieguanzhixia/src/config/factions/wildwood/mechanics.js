/** 林间异境招牌机制（隐身 / 扎根）；表现见 factionStealth / factionRoot。 */
export const STEALTH_RULES = {
    idleSeconds: 2.2,
    revealOnAttackSeconds: 3.5,
    revealOnHitSeconds: 4.5,
    heroIdleSeconds: 1.8,
    /** 战役浓雾关 / 随机战夜雾密林：隐身蓄力更快。 */
    nightIdleMul: 0.62,
};

export const ROOT_RULES = {
    toggleRadius: 200,
    regenHpPerSecond: 0.022,
    towerDamage: 19,
    towerRange: 268,
    towerInterval: 1.35,
    maxRootedAllies: 6,
};

/** 荆棘护卫树甲：未扎根时缓慢回血；扎根走 ROOT_RULES，不叠两份。 */
export const BARK_RULES = {
    regenHpPerSecond: 0.012,
};