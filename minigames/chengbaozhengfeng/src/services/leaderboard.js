/**
 * 排行榜薄封装：把结算成绩提交到平台榜单，并打开平台标准榜单页。
 * 所有失败都只返回结果、不抛出，避免影响正常对局。
 */
import { getLeaderboardManager } from "./LeaderboardService.js";

let manager = null;
let managerFailed = false;

function getManager() {
    if (manager) return manager;
    if (managerFailed) return null;
    try {
        manager = getLeaderboardManager({ testPlayerName: "测试指挥官" });
    } catch (error) {
        managerFailed = true;
        manager = null;
    }
    return manager;
}

export function leaderboardAvailable() {
    return !!getManager();
}

function withTimeout(promise, ms) {
    return new Promise(function (resolve, reject) {
        let settled = false;
        const timer = setTimeout(function () {
            if (settled) return;
            settled = true;
            reject(new Error("timeout"));
        }, ms);
        promise.then(
            function (value) {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                resolve(value);
            },
            function (error) {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                reject(error);
            }
        );
    });
}

export async function submitScores(scores) {
    const lb = getManager();
    if (!lb || !Array.isArray(scores) || !scores.length) return { ok: false, reason: "unavailable" };
    try {
        await withTimeout(lb.submitScores({ scores: scores }), 8000);
        return { ok: true };
    } catch (error) {
        return { ok: false, reason: String((error && error.message) || error) };
    }
}

export async function openLeaderboardPanel(leaderboardId) {
    const lb = getManager();
    if (!lb) return { ok: false, reason: "排行榜暂不可用" };
    try {
        await lb.openLeaderboard({
            leaderboardId: leaderboardId || "endless-best",
            showEntryTime: true,
        });
        return { ok: true };
    } catch (error) {
        return { ok: false, reason: String((error && error.message) || error) };
    }
}

/**
 * 结算上报：无尽最高关卡进总榜与周榜，主线最佳用时总和进用时榜。
 * 只提交真实成绩，没有成绩时不发请求；一次提交多个榜由平台原子处理。
 */
export function reportBattleScore(payload) {
    const info = payload || {};
    const scores = [];
    const endlessLevel = Math.round(Number(info.endlessLevel) || 0);
    if (info.endless && endlessLevel > 0) {
        const data = { race: info.raceName || "" };
        scores.push({ leaderboardId: "endless-best", score: endlessLevel, data: data });
        scores.push({ leaderboardId: "endless-week", score: endlessLevel, data: data });
    }
    const campaignTimeMs = Math.round(Number(info.campaignTimeMs) || 0);
    if (campaignTimeMs > 0) {
        scores.push({
            leaderboardId: "campaign-time",
            score: campaignTimeMs,
            data: { cleared: Math.round(Number(info.clearedLevels) || 0) },
        });
    }
    if (!scores.length) return Promise.resolve({ ok: false, reason: "no-score" });
    return submitScores(scores);
}
