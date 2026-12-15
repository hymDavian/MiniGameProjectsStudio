/**
 * 存档服务：本地 localStorage 为真相源 + 自动保存节奏（30s / 切后台 / 退出 / 重大重置）。
 * 存储适配层：当前后端为 localStorage；远程云存档经 registerCloudSave 注入钩子，
 * 无后端时钩子为 null，不影响本地流程。
 */
import { saveJson, loadJson, removeSave } from "./save.js";
import { migrateSave } from "./state.js";

const SAVE_KEY = "numera-save";

// 云存档钩子（预留）：{ onSave?(save), onClear?() }；未接入平台 SDK 时为 null。
let cloudHook = null;

/** 注册远程云存档钩子；传 null 可摘除。 */
export function registerCloudSave(hook) {
  cloudHook = hook && typeof hook === "object" ? hook : null;
}

export function loadSave() {
  const raw = loadJson(SAVE_KEY, null);
  const merged = migrateSave(raw);
  // 预留：远程有更新时在此合并；当前无后端，直接返回本地档。
  return merged;
}

export function persistSave(save) {
  save.lastSaved = Date.now();
  save.worlds[save.activeWorld] && (save.worlds[save.activeWorld].lastSeen = Date.now());
  const res = saveJson(SAVE_KEY, save);
  if (cloudHook && res.ok) {
    try { cloudHook.onSave?.(save); } catch { /* 云同步失败不阻塞本地存档 */ }
  }
  return res;
}

export function wipeSave() {
  const res = removeSave(SAVE_KEY);
  if (cloudHook) {
    try { cloudHook.onClear?.(); } catch { /* 云端清理失败不阻塞本地重置 */ }
  }
  return res;
}
