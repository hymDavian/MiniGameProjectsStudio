/**
 * 挑战层词缀：第 10 层起每 5 层随机一个全局词缀。
 * 只强化本层怪物或提高本层收益，不改变常态掉落表与主线规则。
 */

export const CHALLENGE_START_DEPTH = 10;
export const CHALLENGE_STEP = 5;

/** 四个词缀：怪物强化与玩家收益各占一半，数值保持克制。 */
export const CHALLENGE_AFFIXES = [
    {
        id: 'frenzy',
        name: '狂暴裂隙',
        desc: '怪物伤害 +20%，本层通关金币 +50%',
        monsterDamage: 1.2,
        clearGold: 0.5,
    },
    {
        id: 'bulwark',
        name: '磐石裂隙',
        desc: '怪物生命 +35%，本层魔法装备寻找 +25%',
        monsterHp: 1.35,
        magicFind: 25,
    },
    {
        id: 'swift',
        name: '迅捷裂隙',
        desc: '怪物移动速度 +20%、生命 +10%，本层金币获取 +20%',
        monsterSpeed: 1.2,
        monsterHp: 1.1,
        goldFind: 20,
    },
    {
        id: 'bounty',
        name: '丰饶裂隙',
        desc: '本层金币获取 +35%，怪物伤害 +10%',
        goldFind: 35,
        monsterDamage: 1.1,
    },
];

export function isChallengeDepth(depth) {
    const d = Math.round(Number(depth) || 0);
    return d >= CHALLENGE_START_DEPTH && d % CHALLENGE_STEP === 0;
}

/** 同一种子与层数得到同一个词缀；返回副本，不共享引用。 */
export function challengeForDepth(depth, seed) {
    if (!isChallengeDepth(depth)) return null;
    const index = Math.abs(Math.round(Number(seed) || 0) + Math.round(Number(depth) || 0) * 7)
        % CHALLENGE_AFFIXES.length;
    return { ...CHALLENGE_AFFIXES[index] };
}

/** 玩家侧收益；直接写入本次运行 stats，随该层结束自然消失。 */
export function applyChallengePlayerMods(stats, affix) {
    if (!stats || !affix) return stats;
    if (affix.goldFind) stats.goldFind = Math.max(0, (Number(stats.goldFind) || 0) + affix.goldFind);
    if (affix.magicFind) stats.magicFind = Math.max(0, (Number(stats.magicFind) || 0) + affix.magicFind);
    return stats;
}

/** 通关额外金币：只有首通且该层带词缀时发放一次。 */
export function challengeClearGold(affix, firstClear) {
    if (!affix || !firstClear) return 0;
    return Math.max(0, Math.round(150 * (Number(affix.clearGold) || 0)));
}