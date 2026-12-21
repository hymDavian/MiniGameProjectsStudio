/** 项目隔离存档：兼容原键；失败保留内存进度并提供可恢复的中文状态。 */
import { getProjectId } from '../runtime/projectId.js';
let status = { ok: true, message: '' };
const saveSubscribers = new Set();
function buildStorageKey(key) { return `pm:${getProjectId()}:${key}`; }
function notifySaveWritten(key) {
    saveSubscribers.forEach(cb => { try { cb(key); } catch (_) { /* 订阅回调异常不影响存档主链路 */ } });
}
export function getSaveStatus() { return Object.assign({}, status); }
export function saveJson(key, data) {
    try {
        const text = JSON.stringify(data), storageKey = buildStorageKey(key);
        if (key === 'campaignSave') {
            const old = localStorage.getItem(storageKey);
            if (old) { try { JSON.parse(old); localStorage.setItem(buildStorageKey('campaignBackup'), old); } catch (_) { /* 无效旧值不覆盖健康备份。 */ } }
        }
        localStorage.setItem(storageKey, text);
        notifySaveWritten(key);
        status = { ok: true, message: '' }; return true;
    } catch (_) { status = { ok: false, message: '本地保存暂时失败，进度仍在本次游戏中。请释放存储空间后点重试保存，也可导出备份。' }; return false; }
}
/** 读取某键的原始存档文本；无存档返回 null（供云存档逐键打包）。 */
export function readSaveText(key) {
    try { return localStorage.getItem(buildStorageKey(key)); } catch (_) { return null; }
}
/** 写入原始存档文本；silent 时不通知写入订阅（云端恢复回写用，避免触发回环上传）。 */
export function writeSaveText(key, text, options = {}) {
    try {
        localStorage.setItem(buildStorageKey(key), String(text));
        if (!options.silent) notifySaveWritten(key);
        status = { ok: true, message: '' }; return true;
    } catch (_) { status = { ok: false, message: '本地保存暂时失败，进度仍在本次游戏中。' }; return false; }
}
/** 订阅本地存档写入；返回取消订阅函数。 */
export function onSaveWritten(cb) {
    if (typeof cb !== 'function') return () => {};
    saveSubscribers.add(cb);
    return () => { saveSubscribers.delete(cb); };
}
export function loadJson(key, fallback) {
    try {
        const raw = localStorage.getItem(buildStorageKey(key));
        if (!raw) return fallback;
        try { return JSON.parse(raw); } catch (_) {
            if (key === 'campaignSave') {
                const backup = localStorage.getItem(buildStorageKey('campaignBackup'));
                if (backup) { try { const data=JSON.parse(backup); status={ok:false,message:'主存档损坏，已读取上一次健康备份；请检查进度后点重试保存。'}; return data; } catch (_) { /* 保留原数据，不静默清档。 */ } }
            }
            status={ok:false,message:'存档暂时无法读取。原数据未删除，可导入此前导出的备份。'}; return fallback;
        }
    } catch (_) { status={ok:false,message:'浏览器暂不允许保存，本次仍可游玩；请允许本地存储或导出备份。'}; return fallback; }
}
export function removeSave(key) { try { localStorage.removeItem(buildStorageKey(key)); return true; } catch (_) { status={ok:false,message:'未能删除指定存档。'};return false; } }

export function registerSaveLabels(labels) { try { localStorage.setItem(buildStorageKey('meta:keyLabelMap'), JSON.stringify({version:1,updatedAt:Date.now(),keyLabels:{campaignSave:'战役与永久成长',campaignBackup:'上一份健康战役备份',audioSettings:'音乐与音效设置'},labels})); } catch (_) { /* 标签失败不改变真实存档状态。 */ } }
