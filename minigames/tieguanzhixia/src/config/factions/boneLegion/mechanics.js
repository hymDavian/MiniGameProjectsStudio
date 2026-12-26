/** 亡骨军团招牌机制：尸体池 / 侵蚀瘟疫 / 招魂经济 */
export const CORPSE_RULES = {
    maxOnField: 24,
    lifeSeconds: 100,
    defaultValue: 1,
    neutralValue: 2,
    heavyValue: 3,
    harvestRadius: 130,
    heroHarvestRadius: 160,
    workerHarvestRadius: 42,
    /** 每点尸体价值回收的资源；掘墓工运回王城或英雄/食尸鬼当场收尸都走这一份。 */
    goldPerValue: 6,
    woodPerValue: 4,
    stonePerValue: 2,
    foodPerValue: 3,
    /** 开局库存与墓场滴漏：没有战斗尸体时经济也不会停摆。 */
    startStock: 2,
    graveyardInterval: 11,
    graveyardValue: 1,
};

export const PLAGUE_RULES = {
    dotSeconds: 4.2,
    dotRateMul: 0.2,
    healReduce: 0.9,
    spreadRadius: 88,
    spreadMul: 0.55,
};
