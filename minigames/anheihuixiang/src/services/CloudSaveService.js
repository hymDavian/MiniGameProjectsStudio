/**
 * 渠道云存档适配层。
 *
 * 业务只读写本服务；真实桥接对象由渠道 adapter 在启动前挂到
 * `window.__PM_CLOUD_SAVE_BRIDGE__`。缺失时所有调用返回 capability_unavailable，
 * 本地 localStorage 仍是兜底存档，不阻断玩家进入游戏。
 *
 * 桥接契约（渠道侧实现）：
 *   {
 *     available(): boolean,
 *     async login(): { ok, uid, name, avatar, raw },
 *     async checkSession(): { ok, reason, code, message },
 *     async load(key): { ok, code, data: string|null, message },
 *     async save(key, value: string): { ok, code, reason, retryAfterMs, message },
 *     async logout(): { ok }
 *   }
 */

import { getProjectId } from '../runtime/projectId.js';

const CLOUD_BRIDGE_KEY = '__PM_CLOUD_SAVE_BRIDGE__';
// 登录缓存必须带项目命名空间：同一 origin 下多款游戏共用 localStorage，裸 key 会串号。
const AUTH_CACHE_KEY = `pm:${getProjectId() || 'unknown'}:de.cloudAuth`;

function getBridge() {
  if (typeof window === 'undefined') return null;
  const bridge = window[CLOUD_BRIDGE_KEY];
  return bridge && typeof bridge === 'object' ? bridge : null;
}

function readCachedAuth() {
  try {
    const raw = localStorage.getItem(AUTH_CACHE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeCachedAuth(auth) {
  try {
    if (auth && auth.ok) localStorage.setItem(AUTH_CACHE_KEY, JSON.stringify({
      uid: auth.uid || '',
      name: auth.name || '',
      avatar: auth.avatar || '',
      at: Date.now(),
    }));
    else localStorage.removeItem(AUTH_CACHE_KEY);
  } catch {
    /* 隐私模式不影响云存档主链路 */
  }
}

function normalizeLogin(result) {
  const ok = !!(result && result.ok !== false && (result.uid || result.openId || result.id || result.code));
  const normalized = {
    ok,
    uid: result?.uid || result?.openId || result?.id || result?.code || '',
    name: result?.name || result?.nickname || '',
    avatar: result?.avatar || result?.avatarUrl || '',
    raw: result?.raw || result,
  };
  writeCachedAuth(normalized);
  return normalized;
}

export function cloudSaveAvailable() {
  const bridge = getBridge();
  if (!bridge) return false;
  if (typeof bridge.available === 'function') return !!bridge.available();
  return typeof bridge.load === 'function' && typeof bridge.save === 'function';
}

export function cachedAuth() {
  return readCachedAuth();
}

/** 只清本地登录缓存（会话过期时用），不调用渠道退出登录。 */
export function clearCachedAuth() {
  writeCachedAuth(null);
}

/** 校验渠道登录会话；桥未提供 checkSession 时返回 ok + unsupported，不阻断缓存登录态。 */
export async function cloudCheckSession() {
  const bridge = getBridge();
  if (!bridge || typeof bridge.checkSession !== 'function') {
    return { ok: true, reason: 'unsupported', message: '' };
  }
  try {
    const result = await bridge.checkSession();
    return {
      ok: result?.ok !== false,
      reason: result?.reason || '',
      code: result?.code || '',
      message: result?.message || '',
    };
  } catch (error) {
    return { ok: false, reason: 'session_check_failed', code: error?.code || '', message: error?.message || '' };
  }
}

export async function cloudLogin() {
  const bridge = getBridge();
  if (!bridge || typeof bridge.login !== 'function') {
    return { ok: false, reason: 'sdk_missing', message: '当前环境未提供 TapTap 登录' };
  }
  try {
    const result = await bridge.login();
    const normalized = normalizeLogin(result);
    return normalized.ok
      ? normalized
      : { ok: false, reason: result?.reason || 'login_failed', message: result?.message || '登录未完成', raw: result };
  } catch (error) {
    return { ok: false, reason: error?.code || 'login_exception', message: error?.message || '登录失败' };
  }
}

export async function cloudLoadProfile(key) {
  const bridge = getBridge();
  if (!bridge || typeof bridge.load !== 'function') {
    return { ok: false, reason: 'sdk_missing', data: null };
  }
  try {
    const result = await bridge.load(key);
    const code = result?.code;
    const ok = result?.ok !== false && (code === 200 || code === 404 || (code === undefined && result?.ok === true))
      && (result.data == null || typeof result.data === 'string');
    return {
      ok,
      reason: ok ? '' : (result?.reason || 'cloud_load_failed'),
      code,
      data: typeof result?.data === 'string' ? result.data : null,
      message: result?.message || '',
      raw: result,
    };
  } catch (error) {
    return { ok: false, reason: error?.code || 'load_exception', data: null, message: error?.message || '' };
  }
}

export async function cloudSaveProfile(key, value) {
  const bridge = getBridge();
  if (!bridge || typeof bridge.save !== 'function') {
    return { ok: false, reason: 'sdk_missing' };
  }
  try {
    const result = await bridge.save(key, String(value));
    const code = result?.code;
    const ok = result?.ok !== false && (code === 200 || code === 429 || (code === undefined && result?.ok === true));
    // 429 是平台上传冷却：请求没有真正落到云端，必须原样保留 reason，
    // 否则业务会把"未上传"当成"已同步"并刷新 lastUploadAt。
    const rateLimited = ok && (code === 429 || result?.reason === 'rate_limited');
    return {
      ok,
      reason: rateLimited ? 'rate_limited' : (ok ? '' : (result?.reason || 'cloud_save_failed')),
      code,
      retryAfterMs: Number(result?.retryAfterMs) || 0,
      message: result?.message || '',
      raw: result,
    };
  } catch (error) {
    return { ok: false, reason: error?.code || 'save_exception', message: error?.message || '' };
  }
}

export async function cloudLogout() {
  const bridge = getBridge();
  writeCachedAuth(null);
  if (!bridge || typeof bridge.logout !== 'function') return { ok: true };
  try {
    return await bridge.logout();
  } catch (error) {
    return { ok: false, reason: error?.code || 'logout_exception' };
  }
}
