/**
 * 暗黑回响 · 挑战榜（平台排行榜接入）
 *
 * 平台提供云端排行榜的存储、排序、周期与标准榜单页；本模块只负责
 * 把游戏内真实结算结果转换成三个稳定榜单的成绩，并在失败时返回
 * 可读原因。当前平台不校验单机存档的真实性，也不提供反作弊证明，
 * 因此界面统一表述为“展示型榜单”，不宣称可信竞技排名。
 *
 * 不写角色档案、不新增本地存档结构，也不消耗任何付费货币。
 */

export const CHALLENGE_BOARDS = Object.freeze([
    Object.freeze({
        id: 'deepest-depth',
        name: '最深层数',
        order: 'desc',
        metric: 'deepest',
        hint: '提交本机已解锁的最深层数；数值越高越靠前。',
    }),
    Object.freeze({
        id: 'fastest-clear',
        name: '最快通关',
        order: 'asc',
        metric: 'clearTime',
        hint: '提交单层从进入到通关结算的用时；用时越短越靠前。',
    }),
    Object.freeze({
        id: 'blessing-count',
        name: '单局祝福数',
        order: 'desc',
        metric: 'blessings',
        hint: '提交本局结束时持有的回响祝福数量；数值越高越靠前。',
    }),
]);

const BOARD_BY_ID = new Map(CHALLENGE_BOARDS.map((board) => [board.id, board]));

let manager = null;
let managerPromise = null;

export function challengeBoard(boardId) {
    return BOARD_BY_ID.get(String(boardId || '')) || null;
}

export function formatClearTime(ms) {
    const total = Math.max(0, Math.round(Number(ms) || 0));
    const minutes = Math.floor(total / 60000);
    const seconds = Math.floor((total % 60000) / 1000);
    const millis = total % 1000;
    return `${minutes}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

export function formatBoardScore(boardId, entry) {
    if (!entry) return '尚未读取';
    if (entry.ok !== true) return entry.message || '暂不可用';
    const score = entry.score;
    if (!score) return '暂无成绩';
    if (score.scoreDisplay) return String(score.scoreDisplay);
    if (boardId === 'fastest-clear') return formatClearTime(score.score);
    return String(score.score);
}

/** 只读本机挑战参考值；不写档案，也不把本机值冒充平台成绩。 */
export function localChallengeRecords(profile, run) {
    const bestRun = profile?.blessingCodex?.bestRun || {};
    const maxDepth = Math.max(1, Math.round(Number(profile?.maxDepth) || 1));
    const bestBlessings = Math.max(0, Math.round(Number(bestRun.blessings) || 0));
    const bestBlessingDepth = Math.max(0, Math.round(Number(bestRun.depth) || 0));
    const currentBlessings = run?.blessings && Array.isArray(run.blessings.instances)
        ? run.blessings.instances.length : 0;
    return {
        maxDepth,
        bestBlessings,
        bestBlessingDepth,
        currentBlessings,
        currentClearMs: run ? Math.max(0, Math.round(Number(run.clockMs) || 0)) : 0,
        currentDepth: run ? Math.max(0, Math.round(Number(run.depth) || 0)) : 0,
    };
}

function rawText(value) {
    if (typeof value === 'string') return value;
    if (typeof value === 'number' && Number.isFinite(value)) return String(value);
    return '';
}

export function challengeErrorText(error) {
    const code = rawText(error?.code) || rawText(error?.status) || rawText(error?.errorCode);
    const raw = rawText(error?.message) || rawText(error?.msg) || '';
    const known = {
        'SDK_RUNTIME_NOT_LOADED': '排行榜组件尚未加载',
        'PLAYER_LEADERBOARD_RESTRICTED': '当前账号的榜单成绩被限制，暂不能提交',
        '500000': '榜单周期暂不可用',
        '500001': '榜单不存在或尚未发布',
        '500002': '榜单参数不被接受',
        '500101': '排行榜权限尚未开放',
        '500203': '榜单分页凭据已失效',
        '500204': '榜单定义内容冲突',
        '500205': '榜单计分规则已固定',
        '500206': '暂无本人成绩',
        '500207': '当前账号仍在榜单限制中',
        '501400': '排行榜连接失败',
        '501401': '排行榜请求超时，结果可能未确认',
        '501402': '网络异常，暂时无法连接排行榜',
        '501403': '排行榜响应异常',
        '501404': '游戏身份暂不可用，无法读取排行榜',
        '501405': '登录凭证已过期，请稍后重试',
        '501406': '排行榜配置尚未就绪',
        '1045011': '排行榜请求过于频繁，请稍后再试',
    };
    if (known[code]) return known[code];
    if (/not loaded/i.test(raw)) return '排行榜组件尚未加载';
    if (/identity|uuid|openid/i.test(raw)) return '游戏身份暂不可用，无法读取排行榜';
    if (/timeout|timed out/i.test(raw)) return '排行榜请求超时，结果可能未确认';
    if (/network|fetch|offline/i.test(raw)) return '网络异常，暂时无法连接排行榜';
    return raw ? '排行榜暂不可用' : '排行榜暂不可用，请稍后重试';
}

async function getManager() {
    if (manager) return manager;
    if (!managerPromise) {
        managerPromise = import('../services/LeaderboardService.js')
            .then((mod) => {
                manager = mod.getLeaderboardManager();
                return manager;
            })
            .catch((error) => {
                managerPromise = null;
                throw error;
            });
    }
    return managerPromise;
}

function buildScores(input = {}) {
    const scores = [];
    const depth = Math.max(1, Math.round(Number(input.deepest) || 0));
    if (depth >= 1) {
        scores.push({
            leaderboardId: 'deepest-depth',
            score: depth,
            data: { classId: String(input.classId || '').slice(0, 32) },
        });
    }
    const clearMs = Math.max(0, Math.round(Number(input.clearMs) || 0));
    if (clearMs > 0) {
        scores.push({
            leaderboardId: 'fastest-clear',
            score: clearMs,
            data: {
                depth: Math.max(1, Math.round(Number(input.clearDepth) || 1)),
                classId: String(input.classId || '').slice(0, 32),
            },
        });
    }
    const blessings = Math.max(0, Math.round(Number(input.blessingCount) || 0));
    if (blessings > 0) {
        scores.push({
            leaderboardId: 'blessing-count',
            score: blessings,
            data: {
                depth: Math.max(1, Math.round(Number(input.depth) || Number(input.clearDepth) || 1)),
                classId: String(input.classId || '').slice(0, 32),
            },
        });
    }
    return scores;
}

/**
 * 提交一次真实结算结果。只提交调用方明确给出的字段；缺项不补造。
 * 返回显式结果，网络未知结果不自动重放。
 */
export async function submitChallengeScores(input = {}) {
    const scores = buildScores(input);
    if (!scores.length) return { ok: false, reason: 'no_scores', submitted: [], message: '本次没有可提交的成绩' };
    try {
        const boardManager = await getManager();
        const result = await boardManager.submitScores({ scores });
        return {
            ok: true,
            submitted: scores.map((entry) => entry.leaderboardId),
            results: Array.isArray(result?.results) ? result.results : [],
            submissionId: result?.submissionId || '',
        };
    } catch (error) {
        return {
            ok: false,
            reason: 'unavailable',
            code: rawText(error?.code) || rawText(error?.status) || '',
            message: challengeErrorText(error),
            submitted: [],
        };
    }
}

/** 读取三个榜单的本人成绩；单个榜单失败不拖垮其余榜单。 */
export async function loadMyChallengeScores() {
    let boardManager;
    try {
        boardManager = await getManager();
    } catch (error) {
        const message = challengeErrorText(error);
        return {
            ok: false,
            items: {},
            errors: CHALLENGE_BOARDS.map((board) => ({ id: board.id, message })),
            message,
        };
    }
    const items = {};
    const errors = [];
    await Promise.all(CHALLENGE_BOARDS.map(async (board) => {
        try {
            const result = await boardManager.loadCurrentPlayerLeaderboardScore({ leaderboardId: board.id });
            items[board.id] = {
                ok: true,
                score: result?.currentUserScore || null,
                leaderboard: result?.leaderboard || null,
            };
        } catch (error) {
            const code = rawText(error?.code) || rawText(error?.status) || '';
            // 无本人成绩并不代表读取失败。
            if (code === '500206') {
                items[board.id] = { ok: true, score: null, code };
                return;
            }
            const message = challengeErrorText(error);
            items[board.id] = { ok: false, code, message, score: null };
            errors.push({ id: board.id, code, message });
        }
    }));
    return {
        ok: errors.length < CHALLENGE_BOARDS.length,
        items,
        errors,
        message: errors.length ? errors[0].message : '',
    };
}

/** 打开平台标准榜单页；返回 SDK 的关闭句柄或错误。 */
export async function openChallengeBoard(boardId) {
    if (!BOARD_BY_ID.has(String(boardId || ''))) {
        return { ok: false, message: '未知榜单' };
    }
    try {
        const boardManager = await getManager();
        const handle = await boardManager.openLeaderboard({
            leaderboardId: boardId,
            showEntryTime: true,
        });
        return { ok: true, handle, boardId };
    } catch (error) {
        return {
            ok: false,
            boardId,
            code: rawText(error?.code) || rawText(error?.status) || '',
            message: challengeErrorText(error),
        };
    }
}