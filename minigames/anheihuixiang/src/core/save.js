/**
 * 存档封装(架构骨架固定件)。
 *
 * 统一实现平台存储命名约定 `pm:{projectId}:{key}`,业务代码禁止直接
 * 调 localStorage 拼 key(跨项目污染 + 调试面板无法识别)。
 */
import { getProjectId } from "../runtime/projectId.js";
function buildStorageKey(key) {
    return `pm:${getProjectId()}:${key}`;
}
/**
 * 写 JSON 存档;key 用小驼峰,如 highScore、stageProgress。
 * 返回可观察结果,调用方可以忽略;reason 只使用固定短码,不泄露底层信息。
 */
export function saveJson(key, data) {
    try {
        localStorage.setItem(buildStorageKey(key), JSON.stringify(data));
        return { ok: true, reason: '' };
    }
    catch (error) {
        // 隐私模式/存储满时静默失败,游戏继续可玩(存档非致命)
        const name = error && typeof error.name === 'string' ? error.name : '';
        return { ok: false, reason: name === 'QuotaExceededError' ? 'quota_exceeded' : 'storage_unavailable' };
    }
}
/** 读 JSON 存档;解析失败返回 fallback,不抛给玩家。 */
export function loadJson(key, fallback) {
    try {
        const raw = localStorage.getItem(buildStorageKey(key));
        if (!raw)
            return fallback;
        return JSON.parse(raw);
    }
    catch {
        return fallback;
    }
}
export function removeSave(key) {
    try {
        localStorage.removeItem(buildStorageKey(key));
        return { ok: true, reason: '' };
    }
    catch {
        /* 同上,静默 */
        return { ok: false, reason: 'storage_unavailable' };
    }
}
/**
 * 读取原始字符串(不解析)。
 * 用于损坏备份与旧 key 迁移;业务判断"有没有数据"时优先用它,
 * 避免 loadJson 把"损坏"和"没有"混为一谈。
 */
export function readRawSave(key) {
    try {
        return localStorage.getItem(buildStorageKey(key));
    }
    catch {
        return null;
    }
}
/** 写入原始字符串(不序列化),仅供迁移与损坏备份使用。 */
export function writeRawSave(key, raw) {
    try {
        localStorage.setItem(buildStorageKey(key), String(raw));
        return { ok: true, reason: '' };
    }
    catch (error) {
        const name = error && typeof error.name === 'string' ? error.name : '';
        return { ok: false, reason: name === 'QuotaExceededError' ? 'quota_exceeded' : 'storage_unavailable' };
    }
}
/**
 * 读取并区分三种情况:missing(没有数据)/ corrupt(JSON 损坏)/ ok。
 * 损坏时把原始字符串一并返回,调用方负责备份,绝不能静默当空档。
 */
export function loadJsonDetailed(key, fallback) {
    let raw = null;
    try {
        raw = localStorage.getItem(buildStorageKey(key));
    }
    catch {
        return { ok: false, reason: 'storage_unavailable', data: fallback, raw: null };
    }
    if (raw === null || raw === undefined || raw === '') {
        return { ok: true, reason: 'missing', data: fallback, raw: null };
    }
    try {
        return { ok: true, reason: '', data: JSON.parse(raw), raw };
    }
    catch {
        return { ok: false, reason: 'corrupt', data: fallback, raw };
    }
}
/**
 * 找出"同一份存档但前缀不同"的键:项目 ID 变更后的旧键,或更早版本的裸 key。
 * 只读扫描,不修改 localStorage;调用方确认要迁移后再用 adoptForeignSaveKey。
 */
export function findForeignSaveKeys(key) {
    const current = buildStorageKey(key);
    const suffix = `:${key}`;
    const found = [];
    try {
        for (let i = 0; i < localStorage.length; i++) {
            const storageKey = localStorage.key(i);
            if (!storageKey || storageKey === current) continue;
            if (storageKey !== key && !storageKey.endsWith(suffix)) continue;
            const raw = localStorage.getItem(storageKey);
            if (raw) found.push({ storageKey, raw });
        }
    }
    catch {
        return [];
    }
    return found;
}
/** 按完整存储键读原始字符串（只用于核对已有备份，调用方不要自己拼业务键）。 */
export function readRawStorageKey(storageKey) {
    try {
        return localStorage.getItem(storageKey);
    }
    catch {
        return null;
    }
}
/** 列出某个存档键已经写过的损坏备份键，避免同一份原文反复备份把存储撑满。 */
export function listCorruptBackupKeys(key) {
    const prefix = `${buildStorageKey(key)}.corrupt.`;
    const found = [];
    try {
        for (let i = 0; i < localStorage.length; i++) {
            const storageKey = localStorage.key(i);
            if (storageKey && storageKey.startsWith(prefix)) found.push(storageKey);
        }
    }
    catch {
        return [];
    }
    return found;
}
/** 把外来键的原始内容拷进当前命名空间;成功后删除来源,避免重复迁移。 */
export function adoptForeignSaveKey(storageKey, key) {
    try {
        const raw = localStorage.getItem(storageKey);
        if (!raw) return { ok: false, reason: 'missing' };
        const written = writeRawSave(key, raw);
        if (!written.ok) return written;
        try {
            localStorage.removeItem(storageKey);
        }
        catch {
            /* 删不掉来源不影响已迁移的数据。 */
        }
        return { ok: true, reason: '', bytes: raw.length };
    }
    catch {
        return { ok: false, reason: 'storage_unavailable' };
    }
}
