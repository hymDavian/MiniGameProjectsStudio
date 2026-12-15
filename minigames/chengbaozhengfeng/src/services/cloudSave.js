/**
 * 云存档同步：本地存档始终优先保证可玩，云端异步对齐。
 * 进度取并集、资源取较新；冲突时重新读取并合并，不用空档覆盖。
 */
import { CloudSaveService, SaveItem } from "./CloudSaveService.js";
import { getProfile, mergeProfiles, applyMergedProfile } from "../systems/progression.js";

const KEY = "progress";
const SCHEMA_VERSION = 1;

let writeLock = null;
let ready = false;
let lastError = "";
let syncTimer = 0;
let syncing = false;
let pending = false;

function playerHandle() {
    try {
        if (!CloudSaveService || !CloudSaveService.Instance) return null;
        const data = CloudSaveService.Instance.Data;
        return data && data.Player ? data.Player : null;
    } catch (error) {
        return null;
    }
}

function readItemValue(item) {
    if (!item || !item.Value) return null;
    try {
        return typeof item.Value.GetAs === "function" ? item.Value.GetAs() : null;
    } catch (error) {
        return null;
    }
}

function itemLock(item) {
    return item && item.WriteLock ? item.WriteLock : null;
}

export function cloudSaveStatus() {
    return { ready: ready, error: lastError, pending: pending };
}

async function pushProfile() {
    const handle = playerHandle();
    if (!handle) return { ok: false, reason: "unsupported" };
    if (syncing) {
        pending = true;
        return { ok: false, reason: "busy" };
    }
    syncing = true;
    try {
        const profile = getProfile();
        const payload = Object.assign({}, profile, { schemaVersion: SCHEMA_VERSION });
        const result = await handle.SaveAsync({ progress: new SaveItem(payload, writeLock) });
        const savedItem = result && result.progress ? result.progress : null;
        if (itemLock(savedItem)) writeLock = itemLock(savedItem);
        pending = false;
        lastError = "";
        return { ok: true };
    } catch (error) {
        const code = String((error && (error.code || error.message)) || error);
        lastError = code;
        if (code.indexOf("CLOUD_SAVE_CONFLICT") >= 0) {
            try {
                const saved = await handle.LoadAsync(new Set([KEY]));
                const item = saved && typeof saved.get === "function" ? saved.get(KEY) : null;
                writeLock = itemLock(item);
                const remote = readItemValue(item);
                if (remote) applyMergedProfile(mergeProfiles(getProfile(), remote));
                pending = false;
                lastError = "";
                return { ok: false, reason: "conflict-merged" };
            } catch (reloadError) {
                lastError = String((reloadError && reloadError.message) || reloadError);
            }
        }
        pending = true;
        return { ok: false, reason: lastError };
    } finally {
        syncing = false;
    }
}

/** 启动时对齐一次：有云端记录就合并，没有就把本机进度整体上传。 */
export async function initCloudSave() {
    const handle = playerHandle();
    if (!handle) {
        lastError = "unsupported";
        return { ok: false, reason: lastError };
    }
    try {
        const saved = await handle.LoadAsync(new Set([KEY]));
        const item = saved && typeof saved.get === "function" ? saved.get(KEY) : null;
        writeLock = itemLock(item);
        const remote = readItemValue(item);
        if (remote && typeof remote === "object") {
            applyMergedProfile(mergeProfiles(getProfile(), remote));
        }
        ready = true;
        const pushed = await pushProfile();
        return { ok: true, uploaded: pushed.ok };
    } catch (error) {
        lastError = String((error && (error.code || error.message)) || error);
        return { ok: false, reason: lastError };
    }
}

/** 结算等检查点调用：合并短时间内的多次变更，串行上传。 */
export function scheduleCloudSync(delayMs) {
    if (!ready) return;
    pending = true;
    if (syncTimer) window.clearTimeout(syncTimer);
    syncTimer = window.setTimeout(function () {
        syncTimer = 0;
        void pushProfile();
    }, Math.max(500, delayMs || 1500));
}

export async function flushCloudSave() {
    if (syncTimer) {
        window.clearTimeout(syncTimer);
        syncTimer = 0;
    }
    if (!ready) return { ok: false, reason: "not-ready" };
    return pushProfile();
}
