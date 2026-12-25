/**
 * 暗黑回响 · 激励广告余烬币
 *
 * 广告完成由 233 乐园 IAA SDK 判定；余烬币只通过受保护资产活动由服务器发放。
 * 每天配置 10 个独立的每日活动（ad_ember_01..10），每个活动每天只能领取一次，
 * 因此同一账号每天最多获得 10 × 30 余烬币，重复请求由服务器按活动周期去重。
 */

import { loadJson, saveJson } from '../core/save.js';
import { AssetService } from '../services/AssetService.js';
import { rewardAd } from '../services/RewardAdService.js';
import { commerceFailure } from './commerceErrors.js';
import { isLeyuanChannel, platformOpenHint } from './platformLabels.js';
import { isLocalCommerceChannel, awardLocalEmber } from './payments.js';
import { blessingConfig } from './blessings.js';
import { diagnostics } from './stageDiagnostics.js';

export const AD_REWARD_AMOUNT = 30;
export const AD_DAILY_LIMIT = 10;
const SAVE_KEY = 'adRewardDaily';
const BLESSING_SAVE_KEY = 'blessingAdDaily';
const CLAIM_PREFIX = 'ad_ember_';

const state = {
    ready: false,
    starting: false,
    error: '',
    uid: '',
    day: '',
    count: 0,
    limit: AD_DAILY_LIMIT,
    reward: AD_REWARD_AMOUNT,
    supported: false,
    mock: false,
    busy: false,
    last: null,
};

/** 祝福重随广告的独立计数：只播广告，不发放余烬币，也不占用余烬广告额度。 */
const blessingAd = {
    busy: false,
    day: '',
    count: 0,
    limit: 10,
    mock: false,
    last: null,
};

let service = null;
let startPromise = null;
let sdkPromise = null;

/** 当前锁版广告封装需要外部 MetaH5Ad；按需加载，不阻塞游戏首屏。 */
function ensureRewardAdSdk() {
    if (rewardAd.isSdkLoaded()) return Promise.resolve();
    // 非 233 渠道由各自 adapter 注入广告桥，无需拉 233 的 MetaH5Ad，桥就绪即返回。
    if (!isLeyuanChannel()) return Promise.resolve();
    if (sdkPromise) return sdkPromise;
    const pending = new Promise((resolve, reject) => {
        let script = document.getElementById('de-reward-ad-sdk');
        if (!script) {
            script = document.createElement('script');
            script.id = 'de-reward-ad-sdk';
            script.async = true;
            script.src = 'https://cdn.233xyx.com/h5ad/metah5ad_v1.min.js';
        }
        let timer;
        let settled = false;
        const finish = (error) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            script.removeEventListener('load', loaded);
            script.removeEventListener('error', failed);
            if (error) {
                script.remove();
                reject(error);
            } else resolve();
        };
        const loaded = () => finish(rewardAd.isSdkLoaded() ? null : new Error('sdk_missing'));
        const failed = () => finish(new Error('sdk_missing'));
        script.addEventListener('load', loaded);
        script.addEventListener('error', failed);
        timer = setTimeout(() => finish(new Error('sdk_missing')), 8000);
        if (!script.parentNode) document.head.appendChild(script);
    });
    sdkPromise = pending;
    pending.then(() => { sdkPromise = null; }, () => { sdkPromise = null; });
    return pending;
}

function shanghaiDay(now = new Date()) {
    try {
        const parts = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
        }).formatToParts(now);
        const read = (type) => parts.find((part) => part.type === type)?.value || '';
        return `${read('year')}-${read('month')}-${read('day')}`;
    } catch {
        const shifted = new Date(now.getTime() + 8 * 3600 * 1000);
        return shifted.toISOString().slice(0, 10);
    }
}

function normalizeCount(value) {
    const count = Math.round(Number(value) || 0);
    return Math.max(0, Math.min(AD_DAILY_LIMIT, count));
}

function readDailyCount(uid) {
    const day = shanghaiDay();
    const raw = loadJson(SAVE_KEY, null);
    if (!raw || raw.uid !== uid || raw.day !== day) return 0;
    return normalizeCount(raw.count);
}

function writeDailyCount(uid, count) {
    const day = shanghaiDay();
    saveJson(SAVE_KEY, { uid, day, count: normalizeCount(count) });
}

function activityCode(slot) {
    return `${CLAIM_PREFIX}${String(slot).padStart(2, '0')}`;
}

function newRequestId() {
    try {
        if (globalThis.crypto?.randomUUID) {
            return `ad${globalThis.crypto.randomUUID().replace(/-/g, '')}`;
        }
    } catch {
        // fall through
    }
    return `ad${Date.now().toString(36)}${Math.random().toString(36).slice(2, 14)}`;
}

function isAlreadyClaimed(error) {
    const text = String(error?.code || error?.message || error || '');
    return /already|claimed|repeat|duplicate|已领取|重复|周期/i.test(text);
}

export function adRewardState() {
    return state;
}

export async function startAdRewards(recheck = false) {
    if (startPromise) return startPromise;
    if (state.ready && state.supported && !recheck) return state;
    state.starting = true;
    state.error = '';
    const pending = (async () => {
        let stage = '连接广告奖励账户';
        try {
            if (!state.ready) {
                service?.Disconnect?.();
                service = AssetService.Instance;
                const identity = await service.StartAsync();
                state.uid = identity?.uid || '';
                if (!state.uid) throw new Error('login_failed');
                state.ready = true;
            }
            state.day = shanghaiDay();
            state.count = readDailyCount(state.uid);
            stage = '加载广告组件';
            await ensureRewardAdSdk();
            stage = '检测广告能力';
            state.supported = await new Promise((resolve, reject) => {
                const timer = setTimeout(() => reject(new Error('ad_support_timeout')), 8000);
                Promise.resolve().then(() => rewardAd.isAdSupported()).then((supported) => {
                    clearTimeout(timer);
                    resolve(supported);
                }, (error) => {
                    clearTimeout(timer);
                    reject(error);
                });
            });
            state.mock = rewardAd.isMockMode?.() === true;
            if (!state.supported) state.error = `广告能力检测未通过：${platformOpenHint()}，或重新检测`;
            return state;
        } catch (error) {
            // 组件失败不冒充账户失败；保留账户，允许单独重试广告检测。
            state.supported = false;
            state.error = commerceFailure(stage, error);
            return state;
        }
    })();
    startPromise = pending;
    try {
        return await pending;
    } finally {
        if (startPromise === pending) startPromise = null;
        state.starting = false;
    }
}

async function claimSlot(slot) {
    const requestId = newRequestId();
    try {
        const receipt = await service.ClaimActivityAsync(activityCode(slot), requestId);
        return { ok: true, receipt };
    } catch (error) {
        if (isAlreadyClaimed(error)) return { already: true };
        if (error?.outcomeUnknown || error?.requestId) {
            try {
                const operation = await service.GetOperationAsync(requestId);
                if (operation?.completed && operation.result) {
                    return { ok: true, receipt: operation.result };
                }
            } catch {
                // keep the original error
            }
        }
        return { ok: false, error };
    }
}

/**
 * 必须先由玩家点击并确认，广告成功后才调用。返回值只描述本次意图。
 */
export async function watchAdAndClaimEmber() {
    if (state.busy) {
        diagnostics?.ad('ember', 'busy');
        return { ok: false, error: '正在处理上一次广告' };
    }
    state.busy = true;
    state.last = null;
    let stage = '连接广告奖励服务';
    let timedOut = false;
    try {
        if (!state.ready || !state.supported) await startAdRewards();
        if (!state.ready || !state.supported) {
            state.last = { status: 'error', message: state.error || '广告组件未就绪，请重新检测' };
            return { ok: false, error: state.last.message };
        }
        if (state.day !== shanghaiDay()) {
            state.day = shanghaiDay();
            state.count = readDailyCount(state.uid);
        }
        if (state.count >= AD_DAILY_LIMIT) {
            state.last = { status: 'limit', message: '今日10次广告奖励已用完' };
            return { ok: false, limit: true, error: state.last.message };
        }

        stage = '播放激励广告';
        const adResult = await rewardAd.showRewardVideoAd({ timeoutMs: 120000 });
        state.mock = adResult?.mocked === true || rewardAd.isMockMode?.() === true;
        if (adResult?.success !== true || adResult.status !== 4) {
            timedOut = adResult?.reason === 'timeout';
            const cancelled = adResult?.reason === 'closed' || adResult?.reason === 'skipped';
            const unsupported = adResult?.reason === 'unsupported';
            const missing = adResult?.reason === 'sdk_missing';
            if (unsupported || missing) state.supported = false;
            state.last = {
                status: cancelled ? 'cancelled' : 'error',
                message: cancelled ? '已取消观看广告，不发放奖励'
                    : missing ? '广告组件未加载，请重新检测广告'
                        : unsupported ? `当前环境不支持广告，${platformOpenHint()}后重新检测`
                            : adResult?.reason === 'timeout' ? '广告结果确认超时，本次不发放奖励'
                                : '广告播放未完成或返回异常，本次不发放奖励',
            };
            return { ok: false, cancelled, error: state.last.message };
        }

        stage = '领取广告奖励';
        if (isLocalCommerceChannel()) {
            const wallet = awardLocalEmber(AD_REWARD_AMOUNT);
            if (!wallet) {
                state.last = { status: 'error', message: '本地钱包保存失败，未发放余烬币，未扣次数，请检查存储空间' };
                return { ok: false, error: state.last.message };
            }
            state.count = Math.min(AD_DAILY_LIMIT, state.count + 1);
            writeDailyCount(state.uid, state.count);
            state.last = {
                status: 'delivered',
                message: `观看广告获得 ${AD_REWARD_AMOUNT} 余烬币`,
                slot: state.count,
            };
            return { ok: true, reward: AD_REWARD_AMOUNT, count: state.count, limit: AD_DAILY_LIMIT, wallet, mocked: state.mock };
        }
        let claimed = null;
        for (let slot = state.count + 1; slot <= AD_DAILY_LIMIT; slot++) {
            const result = await claimSlot(slot);
            if (result.ok || result.already) {
                state.count = slot;
                writeDailyCount(state.uid, state.count);
                if (result.ok) { claimed = { slot, receipt: result.receipt }; break; }
                continue;
            }
            state.last = { status: 'error', message: `${commerceFailure(stage, result.error)}；奖励状态待确认，请刷新资产` };
            return { ok: false, error: state.last.message };
        }
        if (!claimed) {
            state.last = { status: 'limit', message: '今日10次广告奖励已用完' };
            return { ok: false, limit: true, error: state.last.message };
        }

        let wallet = null;
        let warning = '';
        try {
            wallet = await service.GetAssetsAsync();
        } catch (error) {
            // 回执已证明发奖，只把余额刷新标记为待恢复，不能重发奖励。
            warning = `奖励已到账；${commerceFailure('刷新余额', error)}，请刷新资产`;
        }
        state.last = {
            status: 'delivered',
            message: warning || `观看广告获得 ${AD_REWARD_AMOUNT} 余烬币`,
            slot: claimed.slot,
        };
        return { ok: true, reward: AD_REWARD_AMOUNT, count: state.count, limit: AD_DAILY_LIMIT, wallet, warning, mocked: state.mock };
    } catch (error) {
        state.last = { status: 'error', message: commerceFailure(stage, error) };
        return { ok: false, error: state.last.message };
    } finally {
        state.busy = false;
        diagnostics?.ad('ember', timedOut ? 'timeout' : state.last?.status || 'error', AD_REWARD_AMOUNT);
    }
}

function readBlessingDailyCount(uid) {
    const day = shanghaiDay();
    const raw = loadJson(BLESSING_SAVE_KEY, null);
    if (!raw || raw.uid !== uid || raw.day !== day) return 0;
    return Math.max(0, Math.min(30, Math.round(Number(raw.count) || 0)));
}

function writeBlessingDailyCount(uid, count, limit) {
    const day = shanghaiDay();
    saveJson(BLESSING_SAVE_KEY, {
        uid,
        day,
        count: Math.max(0, Math.min(limit, Math.round(Number(count) || 0))),
    });
}

export function blessingAdState() {
    return {
        busy: blessingAd.busy,
        count: blessingAd.count,
        limit: blessingAd.limit,
        mock: blessingAd.mock,
        last: blessingAd.last,
        supported: state.supported,
        ready: state.ready,
        error: state.error,
    };
}

/**
 * 只播广告、不领取余烬币的入口，用于祝福重随/额外祝福。
 * 成功条件与余烬广告一致（success === true && status === 4）；
 * 失败/取消/超时都不扣次数、不伪造奖励。每日次数独立于余烬广告。
 */
export async function watchRewardAdOnly({ purpose = 'blessing_reroll' } = {}) {
    const placement = purpose === 'blessing_extra' ? 'blessing_extra' : 'blessing_reroll';
    if (blessingAd.busy) {
        diagnostics?.ad(placement, 'busy');
        return { ok: false, error: '正在处理上一次广告' };
    }
    blessingAd.busy = true;
    blessingAd.last = null;
    const cfg = blessingConfig();
    blessingAd.limit = cfg.adDailyLimit;
    let stage = '连接广告服务';
    let timedOut = false;
    try {
        if (!state.ready || !state.supported) await startAdRewards();
        if (!state.ready || !state.supported) {
            blessingAd.last = { status: 'error', message: state.error || '广告组件未就绪，请重新检测' };
            return { ok: false, error: blessingAd.last.message };
        }
        const uid = state.uid;
        if (blessingAd.day !== shanghaiDay() || !blessingAd.day) {
            blessingAd.day = shanghaiDay();
            blessingAd.count = readBlessingDailyCount(uid);
        }
        if (blessingAd.count >= blessingAd.limit) {
            blessingAd.last = { status: 'limit', message: `今日祝福广告次数已用完（${blessingAd.limit} 次）` };
            return { ok: false, limit: true, error: blessingAd.last.message };
        }

        stage = '播放激励广告';
        const adResult = await rewardAd.showRewardVideoAd({ timeoutMs: 120000 });
        blessingAd.mock = adResult?.mocked === true || rewardAd.isMockMode?.() === true;
        if (adResult?.success !== true || adResult.status !== 4) {
            timedOut = adResult?.reason === 'timeout';
            const cancelled = adResult?.reason === 'closed' || adResult?.reason === 'skipped';
            const unsupported = adResult?.reason === 'unsupported';
            const missing = adResult?.reason === 'sdk_missing';
            if (unsupported || missing) state.supported = false;
            blessingAd.last = {
                status: cancelled ? 'cancelled' : 'error',
                message: cancelled ? '已取消观看广告，本次不消耗重随次数'
                    : missing ? '广告组件未加载，请重新检测广告'
                        : unsupported ? `当前环境不支持广告，${platformOpenHint()}后重新检测`
                            : adResult?.reason === 'timeout' ? '广告结果确认超时，本次不消耗次数'
                                : '广告播放未完成或返回异常，本次不消耗次数',
            };
            return { ok: false, cancelled, error: blessingAd.last.message };
        }

        blessingAd.count += 1;
        writeBlessingDailyCount(uid, blessingAd.count, blessingAd.limit);
        blessingAd.last = {
            status: 'delivered',
            message: purpose === 'blessing_extra' ? '广告完成，已获得额外祝福' : '广告完成，已获得一次重随',
        };
        return {
            ok: true,
            count: blessingAd.count,
            limit: blessingAd.limit,
            mocked: blessingAd.mock,
        };
    } catch (error) {
        blessingAd.last = { status: 'error', message: commerceFailure(stage, error) };
        return { ok: false, error: blessingAd.last.message };
    } finally {
        blessingAd.busy = false;
        diagnostics?.ad(placement, timedOut ? 'timeout' : blessingAd.last?.status || 'error');
    }
}

export function disconnectAdRewards() {
    try { service?.Disconnect?.(); } catch { /* ignore */ }
    service = null;
    startPromise = null;
    state.ready = false;
    state.supported = false;
    blessingAd.busy = false;
    blessingAd.last = null;
}
