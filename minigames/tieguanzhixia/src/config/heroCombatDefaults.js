// 旧配置缺少战斗分类时的唯一兼容默认源；正常运行优先读取面板保存值。
const FIELDS = {
    heroAttackInterval:[0.8,0.2,3], heroAttackRange:[90,30,180],
    heroAttackWindup:[0.18,0.05,0.8], heroAttackDuration:[0.42,0.15,1.5],
    shieldDamage:[65,1,300], shieldRange:[135,50,250], shieldArcDegrees:[120,45,180],
    shieldStun:[1.1,0,3], shieldKnockback:[35,0,100],
    dashSeconds:[0.16,0.08,0.5], heroRespawnSeconds:[10,5,30],
    recallSeconds:[5,2,10], recallCooldown:[60,15,120], recallDisengageSeconds:[3,1,8],
    beastHealth:[100,30,500], beastAttack:[16,1,100], beastSpeed:[74,20,160],
    beastAggroRange:[220,80,500], beastLeashRange:[340,120,800],
    beastAttackRange:[48,20,100], beastAttackInterval:[1.4,0.5,4],
    beastAttackWindup:[0.32,0.1,1], beastAttackDuration:[0.7,0.25,2],
};
export function readHeroCombatConfig(raw = {}) {
    const result = {};
    Object.keys(FIELDS).forEach(key => {
        const [fallback,min,max] = FIELDS[key];
        const value = raw[key] === undefined ? fallback : raw[key];
        if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error('战斗配置无效：' + key);
        result[key] = Math.max(min, Math.min(max, value));
    });
    if (result.heroAttackWindup >= result.heroAttackDuration || result.beastAttackWindup >= result.beastAttackDuration) {
        throw new Error('攻击蓄力必须短于完整动作时长');
    }
    if (result.beastLeashRange < result.beastAggroRange) throw new Error('野怪脱战范围不能小于警戒范围');
    return result;
}
