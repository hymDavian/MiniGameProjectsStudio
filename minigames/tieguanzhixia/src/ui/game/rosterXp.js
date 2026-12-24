// 局内英雄队伍的等级/经验展示辅助（只读，不新增持久化经验）。
// 数据来源：world.roster.level / world.roster.xp（全队共享，每局由 campaignRoster 重置）。
import { XP_LEVELS, ROSTER_RULES } from '../../config/campaignExpansion.js';

/** 当前队伍等级与下一级阈值；满级时 threshold 为 null。 */
export function rosterLevelInfo(roster) {
    const rawLevel = Math.floor(Number(roster && roster.level) || 1);
    const maxLevel = Math.max(1, Number(ROSTER_RULES && ROSTER_RULES.maxLevel) || 10);
    const level = Math.max(1, Math.min(maxLevel, rawLevel));
    const xp = Math.max(0, Math.floor(Number(roster && roster.xp) || 0));
    if (level >= maxLevel) return { level, xp, maxLevel: true, threshold: null, toNext: 0 };
    const threshold = Math.max(0, Math.floor(Number(XP_LEVELS[level]) || 0));
    return { level, xp, maxLevel: false, threshold, toNext: Math.max(0, threshold - xp) };
}

/** “Lv.N · 经验 X/Y · 距下一级 N” / “Lv.N · 已满级 · 经验 X”。 */
export function rosterLevelText(roster) {
    const info = rosterLevelInfo(roster);
    if (info.maxLevel) return 'Lv.' + info.level + ' · 已满级 · 经验 ' + info.xp;
    return 'Lv.' + info.level + ' · 经验 ' + info.xp + '/' + info.threshold + ' · 距下一级 ' + info.toNext;
}

/** 指定英雄当前可用技能点（每级 1 点，已分配到该英雄的 active/被动上）。 */
export function skillPointsLeft(roster, heroId) {
    if (!roster) return 0;
    const id = heroId || roster.active;
    const entry = roster.entries && roster.entries[id];
    const skills = entry && entry.skills ? entry.skills : {};
    const used = Object.keys(skills).reduce((sum, key) => sum + (Number(skills[key]) || 0), 0);
    return Math.max(0, (Math.floor(Number(roster.level) || 1) - 1) - used);
}

/** HUD/队伍页共用的一行摘要：等级经验 + 指定英雄可用技能点。 */
export function rosterLevelSummary(roster, heroId) {
    return rosterLevelText(roster) + ' · 技能点 ' + skillPointsLeft(roster, heroId);
}
