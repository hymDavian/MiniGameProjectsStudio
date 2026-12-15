/**
 * 周常裂隙：每 3 天刷新 3 个目标，完成后回营地领取金币与拾烬者经验。
 * 只做轻量周期目标与一个主题小加成，不做签到，不改变怪物与掉落表。
 */

import { clamp } from './data/core.js';

export const WEEKLY_CYCLE_MS = 3 * 24 * 60 * 60 * 1000;

/** 三个固定目标；kind 同时是进度字段名。 */
export const WEEKLY_GOALS = [
    { id: 'floors', kind: 'floors', target: 3, title: '深入裂隙', desc: '通关 3 层地牢', gold: 300, xp: 80 },
    { id: 'bosses', kind: 'bosses', target: 2, title: '守门者猎手', desc: '击败 2 名守门者', gold: 400, xp: 100 },
    { id: 'codex', kind: 'codex', target: 2, title: '回响勘探', desc: '图鉴新发现 2 件', gold: 250, xp: 80 },
];

/** 主题按周期轮换，只给有上限的小加成。 */
export const WEEKLY_THEMES = [
    { id: 'tide_wealth', name: '回响潮汐 · 财富', desc: '本周期金币获取 +10%', goldFind: 10, magicFind: 0 },
    { id: 'tide_seek', name: '回响潮汐 · 寻觅', desc: '本周期魔法装备寻找 +8%', goldFind: 0, magicFind: 8 },
];

function clampCount(value, max = 99) {
    return clamp(Math.round(Number(value) || 0), 0, max);
}

export function createWeeklyState(now = Date.now(), cycleIndex = 0) {
    return {
        version: 1,
        cycleStart: Math.max(0, Math.round(Number(now) || 0)),
        cycleIndex: Math.max(0, Math.round(Number(cycleIndex) || 0)),
        progress: { floors: 0, bosses: 0, codex: 0 },
        claimed: [],
    };
}

export function weeklyTheme(stateOrProfile) {
    const state = stateOrProfile?.weekly || stateOrProfile || null;
    const index = Math.max(0, Math.round(Number(state?.cycleIndex) || 0));
    return WEEKLY_THEMES[index % WEEKLY_THEMES.length];
}

/** 周期是否仍然有效（时间回拨也视为过期，避免长期停留）。 */
export function isWeeklyCycleValid(state, now = Date.now()) {
    if (!state || typeof state !== 'object') return false;
    const start = Math.round(Number(state.cycleStart) || 0);
    if (!start) return false;
    const elapsed = now - start;
    return elapsed >= 0 && elapsed < WEEKLY_CYCLE_MS;
}

export function sanitizeWeeklyState(raw, now = Date.now()) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return createWeeklyState(now, 0);
    if (!isWeeklyCycleValid(raw, now)) {
        const index = Math.max(0, Math.round(Number(raw.cycleIndex) || 0));
        return createWeeklyState(now, index + 1);
    }
    const claimed = [];
    for (const entry of Array.isArray(raw.claimed) ? raw.claimed : []) {
        const id = typeof entry === 'string' ? entry.slice(0, 32) : '';
        if (!id || claimed.includes(id) || !WEEKLY_GOALS.some((goal) => goal.id === id)) continue;
        claimed.push(id);
    }
    return {
        version: 1,
        cycleStart: Math.max(0, Math.round(Number(raw.cycleStart) || 0)),
        cycleIndex: Math.max(0, Math.round(Number(raw.cycleIndex) || 0)),
        progress: {
            floors: clampCount(raw.progress?.floors),
            bosses: clampCount(raw.progress?.bosses),
            codex: clampCount(raw.progress?.codex),
        },
        claimed,
    };
}

/** 登录/进层时确保周期有效；过期则自然开启下一周期。 */
export function ensureWeeklyState(profile, now = Date.now()) {
    if (!profile) return null;
    if (isWeeklyCycleValid(profile.weekly, now)) {
        return { state: profile.weekly, refreshed: false };
    }
    const index = Math.max(0, Math.round(Number(profile.weekly?.cycleIndex) || 0));
    profile.weekly = createWeeklyState(now, profile.weekly ? index + 1 : 0);
    return { state: profile.weekly, refreshed: true };
}

export function addWeeklyProgress(profile, kind, amount = 1, now = Date.now()) {
    const ensured = ensureWeeklyState(profile, now);
    if (!ensured) return null;
    const goal = WEEKLY_GOALS.find((entry) => entry.kind === kind);
    if (!goal) return null;
    const state = ensured.state;
    const before = clampCount(state.progress[kind]);
    if (before >= goal.target) {
        return { goal, progress: before, completed: true, alreadyComplete: true, refreshed: ensured.refreshed };
    }
    const gain = Math.max(1, Math.round(Number(amount) || 1));
    const after = Math.min(goal.target, before + gain);
    state.progress[kind] = after;
    return { goal, progress: after, completed: after >= goal.target, alreadyComplete: false, refreshed: ensured.refreshed };
}

/** 领取目标奖励；只标记领取并返回数额，金币与经验由世界系统发放。 */
export function claimWeeklyGoal(profile, goalId, now = Date.now()) {
    const ensured = ensureWeeklyState(profile, now);
    if (!ensured) return { ok: false, reason: 'no_profile' };
    const state = ensured.state;
    const goal = WEEKLY_GOALS.find((entry) => entry.id === goalId);
    if (!goal) return { ok: false, reason: 'unknown_goal' };
    if ((state.claimed || []).includes(goal.id)) return { ok: false, reason: 'already_claimed', goal };
    if (clampCount(state.progress[goal.kind]) < goal.target) return { ok: false, reason: 'not_complete', goal };
    state.claimed = [...(state.claimed || []), goal.id];
    return { ok: true, reason: '', goal, gold: goal.gold, xp: goal.xp };
}

export function weeklyRemainingMs(profile, now = Date.now()) {
    const state = profile?.weekly;
    if (!isWeeklyCycleValid(state, now)) return 0;
    return Math.max(0, Math.round(state.cycleStart) + WEEKLY_CYCLE_MS - now);
}

/** 主题加成只在周期有效时生效，过期不残留。 */
export function weeklyThemeMods(profile, now = Date.now()) {
    if (!isWeeklyCycleValid(profile?.weekly, now)) return [];
    const theme = weeklyTheme(profile.weekly);
    const mods = [];
    if (theme.goldFind) mods.push({ stat: 'goldFind', value: theme.goldFind });
    if (theme.magicFind) mods.push({ stat: 'magicFind', value: theme.magicFind });
    return mods;
}