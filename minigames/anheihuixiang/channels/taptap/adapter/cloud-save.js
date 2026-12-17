/**
 * TapTap 小游戏登录 / 云存档桥。
 *
 * 官方真机桥为全局 `tap`：
 *   - 登录：`tap.login({ success, fail, complete })`，成功返回 `res.code`；
 *   - 会话：`tap.checkSession({ success, fail, complete })`；
 *   - 用户资料：`tap.getUserInfo({ withCredentials, lang, success, fail, complete })`；
 *   - 云存档：`tap.getCloudSaveManager()`；
 *   - 本地文件：`tap.getFileSystemManager()`；`tap.env.USER_DATA_PATH`。
 *
 * 业务侧仍只依赖 CloudSaveService 归一后的 `{ ok, uid, name, avatar, data, message }`。
 * 没有注入 `tap` 时返回 capability_unavailable，本地 localStorage 继续兜底，不阻止进入游戏。
 */

const CAPABILITY_UNAVAILABLE = 'capability_unavailable';
const ARCHIVE_NAME = 'dark_echo_auto_save';
const ARCHIVE_FILE_NAME = 'dark_echo_profile.json';
const TEMP_FILE_NAME = 'dark_echo_profile_temp.json';
const CLOUD_UPLOAD_COOLDOWN_MS = 60_000;
let lastUploadAt = 0;

function pickHost() {
  if (typeof globalThis === 'undefined') return null;
  const hosts = [globalThis.tap, globalThis.TapTap, globalThis.TAPTAP, globalThis.taptap];
  for (const host of hosts) {
    if (host && typeof host === 'object') return host;
  }
  return null;
}

/**
 * 以 owner 为 this 调用平台回调式 API，并兼容返回 Promise 的实现。
 * owner 必须是被调用方法真正所属的对象（tap / manager / fs），
 * 否则 SDK 内部读取 this 会抛错，云存档读与写会全部失败。
 */
function callbackPromise(owner, fn, args = []) {
  if (!owner || typeof fn !== 'function') {
    return Promise.reject({ code: CAPABILITY_UNAVAILABLE, message: 'TapTap 桥未注入' });
  }
  const payload = { ...(args[0] || {}) };
  return new Promise((resolve, reject) => {
    let settled = false;
    const done = (error, result) => {
      if (settled) return;
      settled = true;
      if (error) reject(error);
      else resolve(result);
    };
    payload.success = (res) => done(null, res);
    payload.fail = (error) => done(error, null);
    payload.complete = () => {};
    try {
      const raw = fn.call(owner, payload);
      if (raw && typeof raw.then === 'function') {
        raw.then((res) => done(null, res), (error) => done(error, null));
      }
    } catch (error) {
      done(error, null);
    }
  });
}

function getManager() {
  const host = pickHost();
  if (!host || typeof host.getCloudSaveManager !== 'function') return null;
  try {
    const manager = host.getCloudSaveManager();
    return manager && typeof manager === 'object' ? manager : null;
  } catch {
    return null;
  }
}

function getFs() {
  const host = pickHost();
  if (!host || typeof host.getFileSystemManager !== 'function') return null;
  try {
    const fs = host.getFileSystemManager();
    return fs && typeof fs === 'object' ? fs : null;
  } catch {
    return null;
  }
}

function basePath() {
  const host = pickHost();
  return host?.env?.USER_DATA_PATH || '';
}

function archivePath() {
  return `${basePath()}/${ARCHIVE_FILE_NAME}`;
}

function tempArchivePath() {
  return `${basePath()}/${TEMP_FILE_NAME}`;
}

function normalizeError(error, fallbackMessage) {
  const code = error?.errCode ?? error?.code ?? error?.statusCode ?? '';
  const message = error?.errMsg || error?.message || fallbackMessage;
  return { ok: false, reason: code === CAPABILITY_UNAVAILABLE ? CAPABILITY_UNAVAILABLE : 'cloud_error', code, message, raw: error };
}

function normalizeLoginResult(raw, userInfo) {
  const info = userInfo?.userInfo || userInfo || {};
  const uid = info.openId || info.openid || info.uid || info.id || info.unionId || raw?.code || raw?.sessionKey || '';
  const ok = !!(uid || raw?.code || raw?.sessionKey || raw?.accessToken || raw?.token);
  return {
    ok,
    uid: String(uid),
    name: info.nickName || info.nickname || info.name || '',
    avatar: info.avatarUrl || info.avatar || '',
    raw,
  };
}

async function login() {
  const host = pickHost();
  if (!host || typeof host.login !== 'function') {
    return { ok: false, reason: CAPABILITY_UNAVAILABLE, message: 'TapTap 登录桥未注入' };
  }
  try {
    const raw = await callbackPromise(host, host.login);
    let userInfo = null;
    if (typeof host.getUserInfo === 'function') {
      try {
        userInfo = await callbackPromise(host, host.getUserInfo, [{ withCredentials: false, lang: 'zh_CN' }]);
      } catch {
        // 登录已成功；昵称/头像读不到不阻断云端存档。
      }
    }
    return normalizeLoginResult(raw, userInfo);
  } catch (error) {
    return normalizeError(error, '登录未完成');
  }
}

async function readFileText(filePath) {
  const fs = getFs();
  if (!fs || typeof fs.readFile !== 'function') throw { code: CAPABILITY_UNAVAILABLE, message: '文件读取桥未注入' };
  const res = await callbackPromise(fs, fs.readFile, [{ filePath, encoding: 'utf8' }]);
  return typeof res?.data === 'string' ? res.data : (typeof res?.fileData === 'string' ? res.fileData : '');
}

async function writeFileText(filePath, text) {
  const fs = getFs();
  if (!fs || typeof fs.writeFile !== 'function') throw { code: CAPABILITY_UNAVAILABLE, message: '文件写入桥未注入' };
  await callbackPromise(fs, fs.writeFile, [{ filePath, data: text, encoding: 'utf8' }]);
}

async function listArchives() {
  const manager = getManager();
  if (!manager || typeof manager.getArchiveList !== 'function') throw { code: CAPABILITY_UNAVAILABLE, message: '云存档列表桥未注入' };
  const res = await callbackPromise(manager, manager.getArchiveList, [{}]);
  const list = res?.saves || res?.archives || res?.list || res?.data || [];
  return Array.isArray(list) ? list : [];
}

/** 存档名在不同 SDK 版本里字段名不一致；全部兼容，避免误取到别人的存档。 */
function archiveName(item) {
  return String(item?.name || item?.archiveName || item?.archive_name || '');
}

function matchArchive(list) {
  if (!Array.isArray(list) || !list.length) return null;
  const named = list.find((item) => archiveName(item) === ARCHIVE_NAME);
  if (named) return named;
  // 兼容列表项不带名字的旧版桥：全部没有名字时退回首条（本应用存档）。
  // 有名字却不匹配时宁可新建，也绝不覆盖玩家手动命名的存档。
  const anyNamed = list.some((item) => archiveName(item));
  return anyNamed ? null : list[0];
}

function archiveFileId(archive) {
  return archive?.fileId || archive?.archiveFileId || archive?.fileID || '';
}

function profilePlaytime(profile) {
  const createdAt = Number(profile?.createdAt || 0);
  const playTime = Number(profile?.playTime ?? profile?.playtime ?? 0);
  if (Number.isFinite(playTime) && playTime > 0) return Math.max(0, Math.round(playTime / 1000));
  if (createdAt > 0) return Math.max(0, Math.round((Date.now() - createdAt) / 1000));
  return 0;
}

async function load() {
  try {
    const list = await listArchives();
    const archive = matchArchive(list);
    if (!archive) return { ok: true, code: 404, data: null, message: '云端暂无存档' };
    const manager = getManager();
    const targetPath = tempArchivePath();
    await callbackPromise(manager, manager.getArchiveData, [{
      archiveUUID: archive.uuid,
      archiveFileId: archiveFileId(archive),
      targetFilePath: targetPath,
    }]);
    const text = await readFileText(targetPath);
    return { ok: true, code: 200, data: text || null, message: '', raw: archive };
  } catch (error) {
    if (error?.code === CAPABILITY_UNAVAILABLE) {
      return { ok: false, code: 400, reason: CAPABILITY_UNAVAILABLE, message: '云存档读取桥未注入', raw: error };
    }
    return normalizeError(error, '云端读取失败');
  }
}

async function save(key, value) {
  const now = Date.now();
  const cooldownRemain = CLOUD_UPLOAD_COOLDOWN_MS - (now - lastUploadAt);
  if (cooldownRemain > 0) {
    return {
      ok: true,
      code: 429,
      reason: 'rate_limited',
      retryAfterMs: cooldownRemain,
      message: `云端上传冷却中，${Math.ceil(cooldownRemain / 1000)} 秒后重试`,
    };
  }
  try {
    const manager = getManager();
    if (!manager) throw { code: CAPABILITY_UNAVAILABLE, message: '云存档管理器未注入' };
    if (!basePath()) throw { code: 'env_missing', message: '本地存档路径不可用' };

    let profileMeta = { level: 0, playtime: 0 };
    try {
      const parsed = JSON.parse(String(value));
      const active = Array.isArray(parsed.slots) ? parsed.slots[parsed.activeSlot || 0] : null;
      profileMeta.level = Number(active?.level || 0);
      profileMeta.playtime = profilePlaytime(active);
    } catch {
      /* 元数据解析失败不阻断主存档上传。 */
    }

    const filePath = archivePath();
    await writeFileText(filePath, String(value));

    const list = await listArchives();
    const archive = matchArchive(list);
    const level = Math.max(1, profileMeta.level || Number(archive?.metaData?.playtime || archive?.playtime || 0));
    const dateText = new Date().toLocaleString();
    const options = {
      archiveMetaData: {
        name: ARCHIVE_NAME,
        summary: `Lv.${level} · ${dateText}`,
        playtime: Math.max(0, profileMeta.playtime),
      },
      archiveFilePath: filePath,
      success: undefined,
      fail: undefined,
    };

    if (archive?.uuid) {
      await callbackPromise(manager, manager.updateArchive, [{
        archiveUUID: archive.uuid,
        archiveFileId: archiveFileId(archive),
        ...options,
      }]);
    } else {
      await callbackPromise(manager, manager.createArchive, [options]);
    }
    lastUploadAt = Date.now();
    return { ok: true, code: 200, message: '' };
  } catch (error) {
    if (error?.code === CAPABILITY_UNAVAILABLE) {
      return { ok: false, code: 400, reason: CAPABILITY_UNAVAILABLE, message: '云存档写入桥未注入', raw: error };
    }
    return normalizeError(error, '云端保存失败');
  }
}

async function logout() {
  const host = pickHost();
  if (!host || typeof host.logout !== 'function') return { ok: true };
  try {
    await callbackPromise(host, host.logout, [{}]);
  } catch {
    /* 真机是否有退出登录桥不阻断游戏；登录缓存由服务层清除。 */
  }
  return { ok: true };
}

/**
 * 校验当前登录会话是否仍然有效。
 * 桥没有 checkSession 时返回 ok + reason: 'unsupported'，不阻断已缓存登录态。
 */
async function checkSession() {
  const host = pickHost();
  if (!host || typeof host.checkSession !== 'function') {
    return { ok: true, reason: 'unsupported', message: '' };
  }
  try {
    await callbackPromise(host, host.checkSession, [{}]);
    return { ok: true, reason: '', message: '' };
  } catch (error) {
    const normalized = normalizeError(error, '登录状态未知');
    // 只有明确像"会话失效"才判过期；网络抖动不能把玩家踢下线。
    const text = `${normalized.code} ${normalized.message}`.toLowerCase();
    const expired = /session|expire|login|token|未登录|过期|失效/.test(text);
    return { ...normalized, reason: expired ? 'session_expired' : 'session_check_failed' };
  }
}

export const tapCloudBridge = {
  available: () => !!pickHost() && !!getManager() && !!getFs(),
  login,
  checkSession,
  load,
  save,
  logout,
};

export function installTapCloudBridge() {
  if (typeof window === 'undefined') return;
  window.__PM_CLOUD_SAVE_BRIDGE__ = tapCloudBridge;
}
