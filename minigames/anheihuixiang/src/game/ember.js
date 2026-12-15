/**
 * 拾烬者等级：档案级长期成长。
 * 只记录累计经验与等级，给有上限的小加成，不提供永久战力碾压。
 */

import { clamp } from './data/core.js';

export const EMBER_MAX_LEVEL = 10;
/** 每级所需累计经验；索引 0 对应 Lv.1。 */
export const EMBER_LEVEL_XP = [0, 50, 120, 230, 380, 580, 830, 1140, 1520, 1950];
export const EMBER_XP_CAP = EMBER_LEVEL_XP[EMBER_MAX_LEVEL - 1];

/** 经验来源固定值，文档与实现共用一组数字。 */
export const EMBER_XP_SOURCES = {
    floor: '通关楼层',
    boss: '击败守门者',
    codex: '图鉴新发现',
};

export function createEmberTrail() {
    return { version: 1, xp: 0 };
}

export function clampEmberXp(value) {
    return clamp(Math.round(Number(value) || 0), 0, EMBER_XP_CAP);
}

export function emberLevelForXp(xp) {
    const value = clampEmberXp(xp);
    let level = 1;
    for (let i = 0; i < EMBER_LEVEL_XP.length; i++) {
        if (value >= EMBER_LEVEL_XP[i]) level = i + 1;
    }
    return Math.min(EMBER_MAX_LEVEL, level);
}

/** 读取等级进度；满级时 span 固定为 1，避免除零。 */
export function emberProgress(profileOrTrail) {
    const trail = profileOrTrail?.ember || profileOrTrail || null;
    const xp = clampEmberXp(trail?.xp);
    const level = emberLevelForXp(xp);
    const max = level >= EMBER_MAX_LEVEL;
    const floorXp = EMBER_LEVEL_XP[level - 1];
    const nextXp = max ? EMBER_XP_CAP : EMBER_LEVEL_XP[level];
    const span = Math.max(1, nextXp - floorXp);
    const current = max ? span : clamp(xp - floorXp, 0, span);
    return {
        xp,
        level,
        max,
        floorXp,
        nextXp,
        current,
        span,
        pct: max ? 100 : clamp(Math.round((current / span) * 100), 0, 100),
    };
}

/** 等级奖励：有上限的小加成，只读等级，不写档案。 */
export function emberMods(profileOrTrail) {
    const { level } = emberProgress(profileOrTrail);
    const mods = [];
    if (level >= 2) mods.push({ stat: 'goldFind', value: 5 });
    if (level >= 3) mods.push({ stat: 'magicFind', value: 4 });
    if (level >= 5) mods.push({ stat: 'goldFind', value: 5 });
    if (level >= 6) mods.push({ stat: 'lifePercent', value: 2 });
    if (level >= 8) mods.push({ stat: 'allRes', value: 4 });
    if (level >= 10) mods.push({ stat: 'magicFind', value: 4 });
    return mods;
}

/** 增加经验；返回升级前后的等级，供界面提示与自测核验。 */
export function addEmberXp(profile, amount, source = '') {
    if (!profile) return { ok: false, reason: 'no_profile', gained: 0, levelBefore: 0, levelAfter: 0, leveled: false };
    if (!profile.ember || typeof profile.ember !== 'object') profile.ember = createEmberTrail();
    const gain = Math.max(0, Math.round(Number(amount) || 0));
    if (!gain) return { ok: false, reason: 'no_gain', gained: 0, levelBefore: emberLevelForXp(profile.ember.xp), levelAfter: emberLevelForXp(profile.ember.xp), leveled: false };
    const levelBefore = emberLevelForXp(profile.ember.xp);
    profile.ember.xp = clampEmberXp(profile.ember.xp + gain);
    const levelAfter = emberLevelForXp(profile.ember.xp);
    return {
        ok: true,
        reason: '',
        gained: gain,
        xp: profile.ember.xp,
        levelBefore,
        levelAfter,
        leveled: levelAfter > levelBefore,
        source,
    };
}

/** 旧档迁移：没有经验字段时按既有进度估算，避免长期玩家回到 Lv.1。 */
export function legacyEmberXp(raw) {
    if (!raw || typeof raw !== 'object') return 0;
    const codex = raw.itemCodex && typeof raw.itemCodex === 'object' ? raw.itemCodex : {};
    const codexTotal = (codex.uniques?.length || 0) + (codex.sets?.length || 0);
    const bossKeys = Array.isArray(raw.bossExclusiveKeys) ? raw.bossExclusiveKeys.length : 0;
    const maxDepth = Math.max(1, Math.round(Number(raw.maxDepth) || 1));
    const kills = Math.max(0, Math.round(Number(raw.kills) || 0));
    return clampEmberXp(kills + maxDepth * 15 + bossKeys * 30 + codexTotal * 20);
}

export function sanitizeEmberTrail(raw, fallbackXp = 0) {
    const trail = createEmberTrail();
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
        trail.xp = clampEmberXp(raw.xp);
    } else {
        trail.xp = clampEmberXp(fallbackXp);
    }
    return trail;
}

/** 可读的等级加成摘要，用于营地卡片与自测观察。 */
export function emberModsText(profileOrTrail) {
    return emberMods(profileOrTrail)
        .map((mod) => {
            const label = {
                goldFind: '金币获取',
                magicFind: '魔法装备寻找',
                lifePercent: '生命上限',
                allRes: '全抗',
            }[mod.stat] || mod.stat;
            return `${label} +${mod.value}%`;
        })
        .join(' · ');
}