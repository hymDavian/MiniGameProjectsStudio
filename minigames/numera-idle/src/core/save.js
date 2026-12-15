/**
 * 本地存档封装。存储 key 统一前缀 `pm:{projectId}:{key}`，业务代码禁止直接拼 localStorage。
 * 本地文件为真相源；云端镜像预留接口，当前版本只做本地。
 */
import { getProjectId } from "../runtime/projectId.js";

function buildKey(key) { return `pm:${getProjectId()}:${key}`; }

export function saveJson(key, data) {
  try {
    localStorage.setItem(buildKey(key), JSON.stringify(data));
    return { ok: true, reason: "" };
  } catch (error) {
    const name = error?.name === "QuotaExceededError" ? "quota_exceeded" : "storage_unavailable";
    return { ok: false, reason: name };
  }
}

export function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(buildKey(key));
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch { return fallback; }
}

export function removeSave(key) {
  try { localStorage.removeItem(buildKey(key)); return { ok: true }; }
  catch { return { ok: false }; }
}
