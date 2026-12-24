/**
 * TapTap 云存档同步（本地存档始终兜底，云端异步对齐）。
 *
 * 真实桥接对象由 TapTap 渠道 adapter 注入 window.__PM_CLOUD_SAVE_BRIDGE__；
 * 233 乐园 / 本地开发没有桥时返回 unsupported，不改变原有本地存档行为。
 * 自动对齐规则：比较本地最后写入时间与云端 savedAt，较新的一侧覆盖另一侧；手动“从云端恢复”是用户主动覆盖本地。
 *
 * last-write-wins 边界：云档以“整份存档”为单位比较 savedAt，较新整份覆盖较旧整份，
 * 不做逐键/逐笔合并。两台设备都离线游玩后先后上传时，只保留最后一次上传的整份数据；
 * 尤其 TapTap 的 tapCommerce（本机军需钱包/订单/广告分段）也遵循这一规则，
 * 它是本地广告奖励钱包，不是服务端权威余额，不能防双端同时消费或领取。
 */
import { getProjectId } from '../runtime/projectId.js';
import { readSaveText, writeSaveText, onSaveWritten } from '../core/save.js';
import { reloadProgress, listSavedKeys, listKnownProgressKeys } from '../systems/progressService.js';

const BRIDGE_KEY = '__PM_CLOUD_SAVE_BRIDGE__';
const NAMESPACE = `pm:${getProjectId() || 'unknown'}`;
const AUTH_CACHE_KEY = `${NAMESPACE}:ic.cloudAuth`;
const LOCAL_STAMP_KEY = `${NAMESPACE}:ic.cloudLocalAt`;
const ARCHIVE_KEY = 'auto_save';
// 仅同步本地落盘的永久进度、设置与 TapTap 本机军需（tapCommerce）。
// 233 的宝石/券/订单由平台账户保管，不写本地，也不会进入本档；TapTap 的 tapCommerce 是本地
// 广告奖励钱包/订单/广告分段，随整份云档同步，但不是服务端钱包（见文件头 last-write-wins）。
// 待确认交易（pendingCommerce/pendingOrderBuy/pendingAdGem/pendingDraw 等）刻意不进云档，
// 避免双端恢复出同一笔未决请求导致重复扣款，只保留在本机。
// 永久进度键由 progressService 动态给出（全局层 + 阵营层）；其余为设置键与本机军需键。
const STATIC_KEYS = ['adGemClaims', 'campaignAdQuota', 'audioSettings'];
// TapTap 本地军需键（channels/taptap/adapter/tap-commerce.js 的 STATE_KEY）。
// 只有 TapTap 渠道会存在；233 没有该键时 collect/restore 不会多写任何东西，行为不变。
const TAPTAP_LOCAL_KEYS = ['tapCommerce'];
// 旧版单键存档：仅用于恢复/迁移兼容，新上传不再写入旧键。
const LEGACY_KEYS = ['campaignSave', 'campaignBackup'];
function cloudKeys() {
  return [...listSavedKeys(), ...STATIC_KEYS, ...TAPTAP_LOCAL_KEYS];
}
// 恢复方向不能只看本地已有哪些键：新设备的 listSavedKeys 里没有阵营键，
// 否则云端带来的 faction:<id> 会被忽略，随后空本地档还可能反覆盖云端。
function restoreKeys(payload) {
  const allowed = new Set([...listKnownProgressKeys(), ...STATIC_KEYS, ...TAPTAP_LOCAL_KEYS]);
  const keys = Object.keys(payload && payload.data ? payload.data : {}).filter(key => allowed.has(key));
  // 旧版云档只有 campaignSave：仅当云端没有新结构进度键时才作为迁移源写回，避免旧键盖过新结构。
  const hasNewProgress = keys.some(key => key === 'metaGlobal' || key.indexOf('faction:') === 0);
  if (!hasNewProgress) {
    LEGACY_KEYS.forEach(key => { if (payload && payload.data && typeof payload.data[key] === 'string' && keys.indexOf(key) === -1) keys.push(key); });
  }
  return keys;
}
const SYNC_DEBOUNCE_MS = 3000;
const RETRY_LIMIT = 5;

const state = {
  supported: false,
  authed: false,
  uid: '',
  name: '',
  avatar: '',
  status: 'init',
  message: '',
  lastUploadAt: 0,
  lastSyncAt: 0,
  pendingUpload: false,
};

let syncTimer = 0;
let retryTimer = 0;
let retryCount = 0;
let subscribed = false;
let initPromise = null;
const listeners = new Set();

function getBridge() {
  if (typeof window === 'undefined') return null;
  const bridge = window[BRIDGE_KEY];
  return bridge && typeof bridge === 'object' ? bridge : null;
}

function emit() {
  listeners.forEach(listener => { try { listener(cloudSaveStatus()); } catch (_) { /* UI 监听异常不影响同步 */ } });
}

function readAuthCache() {
  try {
    const raw = localStorage.getItem(AUTH_CACHE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (_) {
    return null;
  }
}

function writeAuthCache(auth) {
  try {
    if (auth && auth.uid) localStorage.setItem(AUTH_CACHE_KEY, JSON.stringify({ uid: auth.uid, name: auth.name || '', avatar: auth.avatar || '', at: Date.now() }));
    else localStorage.removeItem(AUTH_CACHE_KEY);
  } catch (_) { /* 隐私模式不影响本地存档主链路 */ }
}

function readStamp() {
  try { return Math.max(0, Number(localStorage.getItem(LOCAL_STAMP_KEY)) || 0); } catch (_) { return 0; }
}

function writeStamp(at) {
  try { localStorage.setItem(LOCAL_STAMP_KEY, String(Math.max(0, Number(at) || Date.now()))); } catch (_) { /* 忽略 */ }
}

export function cloudSaveAvailable() {
  const bridge = getBridge();
  if (!bridge) return false;
  if (typeof bridge.available === 'function') return !!bridge.available();
  return typeof bridge.load === 'function' && typeof bridge.save === 'function';
}

export function cloudSaveStatus() {
  return Object.assign({}, state);
}

export function subscribeCloudStatus(listener) {
  if (typeof listener !== 'function') return () => {};
  listeners.add(listener);
  try { listener(cloudSaveStatus()); } catch (_) { /* 忽略 */ }
  return () => listeners.delete(listener);
}

function hasLocalSave() {
  return [...cloudKeys(), ...LEGACY_KEYS].some(key => typeof readSaveText(key) === 'string');
}

function collectPayload(stamp) {
  const data = {};
  // 只写本地实际存在的键：233 没有 tapCommerce 就不上传；TapTap 有本机军需才带上。
  cloudKeys().forEach((key) => {
    const text = readSaveText(key);
    if (typeof text === 'string') data[key] = text;
  });
  return { version: 1, game: 'tieguanzhixia', savedAt: stamp || Date.now(), data };
}

function parsePayload(raw) {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && parsed.data && typeof parsed.data === 'object' ? parsed : null;
  } catch (_) {
    return null;
  }
}

function applyPayload(payload) {
  let applied = false;
  // 恢复范围 = 本地已有键 + 云端 payload 中属于已注册阵营/白名单的键。
  // 整份云档按 savedAt 取较新一份（last-write-wins）；tapCommerce 也整体覆盖，不逐笔合并。
  const keys = new Set([...cloudKeys(), ...restoreKeys(payload)]);
  keys.forEach((key) => {
    const text = payload.data[key];
    if (typeof text !== 'string') return;
    if (readSaveText(key) === text) return;
    if (writeSaveText(key, text, { silent: true })) applied = true;
  });
  writeStamp(Number(payload.savedAt) || Date.now());
  if (applied) {
    try { reloadProgress(); } catch (_) { /* 进度对象尚未建立时由下次读取加载 */ }
    try { window.dispatchEvent(new CustomEvent('pm:cloud-restored')); } catch (_) { /* 无 DOM 环境忽略 */ }
  }
  return applied;
}

function scheduleRetry(delayMs) {
  if (retryTimer) clearTimeout(retryTimer);
  if (retryCount >= RETRY_LIMIT) return;
  retryCount += 1;
  const wait = Math.max(1000, Math.round(Number(delayMs) || 30000) + 500);
  retryTimer = setTimeout(() => {
    retryTimer = 0;
    if (state.supported && state.authed) void uploadCloud('auto');
  }, wait);
}

async function uploadCloud(reason = 'auto') {
  const bridge = getBridge();
  if (!state.supported || !state.authed || !bridge || typeof bridge.save !== 'function') {
    return { ok: false, reason: 'not_authed' };
  }
  if (state.pendingUpload) return { ok: true, reason: 'pending' };
  state.pendingUpload = true;
  try {
    const stamp = readStamp() || Date.now();
    writeStamp(stamp);
    const payload = collectPayload(stamp);
    const result = await bridge.save(ARCHIVE_KEY, JSON.stringify(payload));
    if (result && result.ok === false) {
      state.status = 'offline';
      state.message = result.message || '云端保存失败，稍后重试';
      if (result.reason !== 'sdk_missing') scheduleRetry(30000);
      emit();
      return { ok: false, reason: result.reason || 'save_failed' };
    }
    if (result && result.reason === 'rate_limited') {
      state.status = 'ready';
      state.message = result.message || '云端上传冷却中，稍后自动重试';
      scheduleRetry(result.retryAfterMs || 60000);
      emit();
      return { ok: true, reason: 'rate_limited', retryAfterMs: Number(result.retryAfterMs) || 0 };
    }
    state.status = 'ready';
    state.lastUploadAt = Date.now();
    state.lastSyncAt = Date.now();
    state.message = reason === 'manual' ? '云端存档已更新' : '已自动同步云端';
    retryCount = 0;
    emit();
    return { ok: true, reason: '' };
  } catch (error) {
    state.status = 'offline';
    state.message = '云端保存失败，稍后重试';
    scheduleRetry(30000);
    emit();
    return { ok: false, reason: 'exception' };
  } finally {
    state.pendingUpload = false;
  }
}

function scheduleCloudSync(delayMs) {
  if (!state.supported || !state.authed) return;
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    syncTimer = 0;
    void uploadCloud('auto');
  }, Math.max(800, Number(delayMs) || SYNC_DEBOUNCE_MS));
}

function handleLocalSave() {
  writeStamp(Date.now());
  if (state.supported && state.authed) scheduleCloudSync();
}

async function syncCloudOnBoot() {
  const bridge = getBridge();
  if (!state.supported || !bridge) {
    state.status = 'unsupported';
    state.message = '当前渠道未接入 TapTap 云存档';
    emit();
    return { ok: false, reason: 'unsupported' };
  }
  if (!state.authed) {
    state.status = 'anonymous';
    state.message = '登录后可同步云端存档';
    emit();
    return { ok: false, reason: 'anonymous' };
  }
  state.status = 'loading';
  state.message = '正在读取云端存档…';
  emit();
  try {
    const remote = await bridge.load(ARCHIVE_KEY);
    if (!remote || remote.ok === false) {
      state.status = 'offline';
      state.message = (remote && remote.message) || '云端读取失败，已使用本地存档';
      emit();
      return { ok: false, reason: (remote && remote.reason) || 'load_failed' };
    }
    const payload = parsePayload(remote.data);
    const localStamp = readStamp();
    const localHas = hasLocalSave();
    if (payload) {
      const remoteAt = Number(payload.savedAt) || 0;
      if (!localHas || remoteAt > localStamp) {
        const applied = applyPayload(payload);
        state.status = 'ready';
        state.lastSyncAt = Date.now();
        state.message = applied ? '已从云端恢复存档' : '云端存档与本地一致';
        emit();
        return { ok: true, restored: applied };
      }
      state.status = 'ready';
      emit();
      const uploaded = await uploadCloud('auto');
      return { ok: true, uploaded: uploaded.ok };
    }
    state.status = 'ready';
    state.message = '云端暂无存档，将以本地存档为准';
    emit();
    if (localHas) {
      const uploaded = await uploadCloud('auto');
      state.message = uploaded.ok ? '本地存档已上传云端' : state.message;
      emit();
    }
    return { ok: true };
  } catch (error) {
    state.status = 'offline';
    state.message = '云端读取失败，已使用本地存档';
    emit();
    return { ok: false, reason: 'exception' };
  }
}

/** 启动时调用：校验登录态并尝试对齐云端存档；桥不可用时立即返回，不阻断进入游戏。 */
export function initCloudSave(options = {}) {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    if (!subscribed) {
      onSaveWritten(handleLocalSave);
      subscribed = true;
    }
    // 应用启动时若本机已有存档但没有时间戳，补记一次，避免首次登录被旧云档覆盖。
    if (!readStamp() && hasLocalSave()) writeStamp(Date.now());
    state.supported = cloudSaveAvailable();
    const bridge = getBridge();
    if (!state.supported || !bridge) {
      state.status = 'unsupported';
      state.message = '当前渠道未接入 TapTap 云存档';
      emit();
      return { ok: false, reason: 'unsupported' };
    }
    const cached = readAuthCache();
    if (cached && cached.uid) {
      state.authed = true;
      state.uid = cached.uid;
      state.name = cached.name || '';
      state.avatar = cached.avatar || '';
      if (typeof bridge.checkSession === 'function') {
        try {
          const session = await bridge.checkSession();
          if (session && session.ok === false && session.reason === 'session_expired') {
            writeAuthCache(null);
            state.authed = false;
            state.uid = '';
            state.name = '';
            state.avatar = '';
            state.status = 'anonymous';
            state.message = 'TapTap 登录已过期，请重新登录同步存档';
            emit();
            return { ok: false, reason: 'session_expired' };
          }
        } catch (_) { /* 会话校验失败不把玩家踢下线 */ }
      }
    }
    const timeoutMs = Math.max(1500, Number(options.timeoutMs) || 8000);
    const sync = syncCloudOnBoot();
    const timeout = new Promise(resolve => setTimeout(() => resolve({ ok: false, reason: 'timeout' }), timeoutMs));
    return Promise.race([sync, timeout]);
  })();
  return initPromise;
}

/** 设置页点「TapTap 登录同步」：授权成功后立刻对齐云端。 */
export async function loginCloud() {
  const bridge = getBridge();
  if (!state.supported || !bridge || typeof bridge.login !== 'function') {
    state.status = 'unsupported';
    state.message = '当前环境不支持 TapTap 云存档';
    emit();
    return { ok: false, reason: 'sdk_missing' };
  }
  state.status = 'logging';
  state.message = '等待 TapTap 授权…';
  emit();
  try {
    const result = await bridge.login();
    if (result && result.ok !== false && result.uid) {
      state.authed = true;
      state.uid = String(result.uid);
      state.name = result.name || '';
      state.avatar = result.avatar || '';
      writeAuthCache({ uid: state.uid, name: state.name, avatar: state.avatar });
      state.status = 'ready';
      state.message = '已登录' + (state.name ? '：' + state.name : '');
      emit();
      await syncCloudOnBoot();
      return { ok: true, uid: state.uid, name: state.name };
    }
    state.status = 'anonymous';
    state.message = (result && result.message) || '登录未完成';
    emit();
    return { ok: false, reason: 'login_failed', message: state.message };
  } catch (error) {
    state.status = 'anonymous';
    state.message = '登录失败，请稍后重试';
    emit();
    return { ok: false, reason: 'exception' };
  }
}

/** 手动从云端恢复（无论时间戳，明确覆盖本地）。 */
export async function restoreCloud() {
  const bridge = getBridge();
  if (!state.supported || !state.authed || !bridge || typeof bridge.load !== 'function') {
    return { ok: false, reason: 'not_authed' };
  }
  state.status = 'loading';
  state.message = '正在读取云端存档…';
  emit();
  try {
    const remote = await bridge.load(ARCHIVE_KEY);
    if (!remote || remote.ok === false) {
      state.status = 'offline';
      state.message = (remote && remote.message) || '云端读取失败，已保留本地存档';
      emit();
      return { ok: false, reason: 'load_failed' };
    }
    const payload = parsePayload(remote.data);
    if (!payload) {
      state.status = 'ready';
      state.message = '云端暂无存档';
      emit();
      return { ok: false, reason: 'empty' };
    }
    const applied = applyPayload(payload);
    state.status = 'ready';
    state.lastSyncAt = Date.now();
    state.message = applied ? '已从云端恢复存档' : '云端存档与本地一致';
    emit();
    return { ok: true, restored: applied };
  } catch (error) {
    state.status = 'offline';
    state.message = '云端读取失败，已保留本地存档';
    emit();
    return { ok: false, reason: 'exception' };
  }
}

/** 手动上传当前进度。 */
export function uploadCloudNow() {
  return uploadCloud('manual');
}

/** 页面退出前尽量把未上传的改动推到云端。 */
export async function flushCloudSave() {
  if (syncTimer) { clearTimeout(syncTimer); syncTimer = 0; }
  if (!state.supported || !state.authed) return { ok: false, reason: 'not_authed' };
  if (state.lastUploadAt >= readStamp()) return { ok: true, reason: 'clean' };
  return uploadCloud('manual');
}
