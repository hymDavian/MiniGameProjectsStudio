import { getProjectId } from '../runtime/projectId.js';
import { createProfile, validateProfile, migrateLegacyProfile } from '../systems/home/index.js';

// Business-key suffixes; every access below adds the authoritative project UUID.
export const PROFILE_STORAGE_KEYS = Object.freeze({
  profile: 'profile',
  profileBackup: 'profileBackup',
  profileCorruptBackup: 'profileCorruptBackup',
  keyLabelMap: 'meta:keyLabelMap',
});

export const PROFILE_ERROR_MESSAGES = Object.freeze({
  PROJECT_ID_UNAVAILABLE: '无法确认项目编号，未读取或写入存档，请重新打开游戏后重试。',
  STORAGE_UNAVAILABLE: '本地存储不可用，请允许浏览器保存数据后重试。',
  STORAGE_READ_FAILED: '无法读取本地存档，原数据未被重置，请稍后重试。',
  STORAGE_WRITE_FAILED: '存档未写入成功，原进度不会被重置，请释放存储空间或检查权限后重试。',
  WRITE_UNCONFIRMED: '暂时无法确认存档是否成功，请使用同一凭据编号重试，不要重复领取奖励。',
  VERSION_CONFLICT: '存档已发生变化，请重新读取后再操作；不会自动重试覆盖当前进度。',
  LOAD_REQUIRED: '已有本地存档，请先读取存档再提交，不能直接覆盖。',
  FUTURE_VERSION: '存档来自更新版本，当前版本仅保留原数据，请更新游戏后再读取。',
  BACKUP_REQUIRES_CONFIRMATION: '发现未知旧版存档或已有不同的损坏备份，请确认备份及恢复方案后再操作，原数据未被覆盖。',
  BACKUP_FAILED: '无法确认原存档已安全备份，已停止保存或恢复，请检查存储空间或权限后重试。',
  INVALID_PROFILE: '存档内容不符合当前格式，未保存，请重新读取后再操作。',
  INVALID_TX_ID: '凭据编号必须是非空、无首尾空白的字符串，且不能超过256个字符。',
  REVISION_OVERFLOW: '存档版本号已超出安全范围，未保存，请保留原存档并寻求帮助。',
});

const CURRENT_SCHEMA = 1;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PROFILE_FIELDS = new Set([
  'schemaVersion', 'revision', 'materials', 'modules', 'buildings', 'tech',
  'heroes', 'selectedHero', 'progress', 'idleAt', 'daily', 'receipts', 'shards',
  'treasures', 'research',
]);
const KEY_LABELS = Object.freeze({
  profile: '家园长期存档',
  profileBackup: '上次有效家园存档',
  profileCorruptBackup: '损坏家园存档原文备份',
  'meta:keyLabelMap': '存储中文标签映射',
});
const FIELD_LABELS = Object.freeze({
  'profile.schemaVersion': '存档格式版本',
  'profile.revision': '存档提交版本',
  'profile.materials': '材料库存',
  'profile.materials.metal': '金属',
  'profile.materials.wood': '木材',
  'profile.materials.herb': '草药',
  'profile.materials.crystal': '魔晶',
  'profile.modules': '模块实例及制作成本',
  'profile.buildings': '家园建筑',
  'profile.tech': '科技进度',
  'profile.heroes': '英雄成长',
  'profile.heroes.mage': '法师',
  'profile.heroes.mage.level': '法师等级',
  'profile.heroes.mage.equipment': '法师装备',
  'profile.heroes.mage.equipment.0': '法师第一装备槽',
  'profile.heroes.mage.equipment.1': '法师第二装备槽',
  'profile.heroes.mage.equipment.2': '法师第三装备槽',
  'profile.heroes.mage.injury': '法师伤势',
  'profile.selectedHero': '当前英雄',
  'profile.progress': '长期探索进度',
  'profile.progress.runs': '累计出征次数',
  'profile.progress.firstLoss': '首次失败记录',
  'profile.progress.tutorial': '教学进度',
  'profile.progress.blueprints': '已获蓝图',
  'profile.progress.unlockedPoints': '已解锁地点',
  'profile.progress.seen': '已查看内容',
  'profile.progress.donations': '待捐献遗物凭证',
  'profile.progress.donations.ember_crown': '余烬王冠待捐献凭证',
  'profile.progress.donations.long_clock': '恒流时计待捐献凭证',
  'profile.progress.donations.citadel_core': '不落城心待捐献凭证',
  'profile.progress.donations.phoenix_ember': '不灭余火待捐献凭证',
  'profile.progress.relicUnlocks': '遗物解锁',
  'profile.progress.affixHistory': '词缀历史',
  'profile.idleAt': '离线收益起点',
  'profile.daily': '每日进度',
  'profile.daily.day': '每日日期',
  'profile.daily.rift': '每日裂隙次数',
  'profile.daily.ads': '每日广告奖励记录',
  'profile.daily.goals': '每日目标进度',
  'profile.daily.goals.progress': '每日目标完成进度',
  'profile.daily.goals.claimed': '已领取的每日目标',
  'profile.receipts': '已完成交易编号',
  'profile.shards': '碎片库存',
  'profile.treasures': '永久宝物库存',
  'profile.research': '进行中的科技研究',
  'profile.research.id': '研究科技',
  'profile.research.level': '研究目标等级',
  'profile.research.startedAt': '研究开始时间',
  'profile.research.completesAt': '研究完成时间',
  'profileCorruptBackup.version': '备份封装版本',
  'profileCorruptBackup.projectId': '备份所属项目',
  'profileCorruptBackup.sourceKey': '原存档业务键',
  'profileCorruptBackup.sourceSchemaVersion': '原存档格式版本',
  'profileCorruptBackup.createdAt': '备份时间',
  'profileCorruptBackup.raw': '损坏存档完整原文',
});

function failure(error) {
  return { ok: false, profile: null, error, message: PROFILE_ERROR_MESSAGES[error] };
}

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function validProfile(value) {
  try {
    return isRecord(value)
      && Object.keys(value).every(key => PROFILE_FIELDS.has(key))
      && value.schemaVersion === CURRENT_SCHEMA
      && Number.isSafeInteger(value.revision) && value.revision >= 0
      && Array.isArray(value.receipts)
      && value.receipts.every(validTxId)
      && new Set(value.receipts).size === value.receipts.length
      && validateProfile(value)?.ok === true;
  } catch {
    return false;
  }
}

function validTxId(value) {
  return typeof value === 'string' && value.length > 0
    && value.length <= 256 && value.trim() === value;
}

// Additive v1 fields: normalize in memory, never rewrite raw bytes on load.
export function normalizeProfile(value) {
  return migrateLegacyProfile(value);
}

function decode(raw) {
  let value;
  try {
    value = JSON.parse(raw);
  } catch {
    return { kind: 'corrupt', schemaVersion: null };
  }
  if (isRecord(value) && typeof value.schemaVersion === 'number'
      && value.schemaVersion > CURRENT_SCHEMA) {
    return { kind: 'future', schemaVersion: value.schemaVersion };
  }
  // No undocumented legacy shape is guessed or silently replaced with defaults.
  if (isRecord(value) && value.schemaVersion !== CURRENT_SCHEMA) {
    const version = value.schemaVersion;
    return {
      kind: 'unsupported',
      schemaVersion: typeof version === 'string' || typeof version === 'number' ? version : null,
    };
  }
  // 先补齐后加字段（每日目标 goals、里程碑 claims 等）的默认值，再校验；
  // 功能上线前生成的旧档缺失这些必填键，不能直接判为损坏。
  const profile = normalizeProfile(value);
  if (validProfile(profile)) return { kind: 'current', profile, schemaVersion: CURRENT_SCHEMA };
  return { kind: 'corrupt', schemaVersion: isRecord(value) ? value.schemaVersion : null };
}

function snapshot(value) {
  try {
    if (!validProfile(value)) return null;
    const raw = JSON.stringify(normalizeProfile(value));
    const parsed = JSON.parse(raw);
    return validProfile(parsed) ? { raw, profile: parsed } : null;
  } catch {
    return null;
  }
}

function read(storage, key) {
  try {
    const raw = storage.getItem(key);
    return raw === null || typeof raw === 'string'
      ? { ok: true, raw }
      : { ok: false, error: 'STORAGE_READ_FAILED' };
  } catch {
    return { ok: false, error: 'STORAGE_READ_FAILED' };
  }
}

// This is a byte guard plus readback, NOT a cross-tab compare-and-swap.
function writeGuarded(storage, key, expectedRaw, raw) {
  const before = read(storage, key);
  if (!before.ok) return before;
  if (before.raw !== expectedRaw) return { ok: false, error: 'VERSION_CONFLICT', raw: before.raw };
  try {
    storage.setItem(key, raw);
  } catch {
    // Some wrappers throw after writing; the readback is authoritative.
  }
  const after = read(storage, key);
  if (!after.ok) return { ok: false, error: 'WRITE_UNCONFIRMED' };
  if (after.raw === raw) return { ok: true, raw };
  return {
    ok: false,
    error: after.raw === expectedRaw ? 'STORAGE_WRITE_FAILED' : 'VERSION_CONFLICT',
    raw: after.raw,
  };
}

function stringMap(value) {
  return isRecord(value) && Object.values(value).every(label => typeof label === 'string');
}

// Labels are best-effort metadata, never a prerequisite for saving progress.
function registerLabels(storage, keys) {
  try {
    const before = read(storage, keys.keyLabelMap);
    if (!before.ok) return;
    let map = { version: 1, keyLabels: {}, labels: {} };
    if (before.raw !== null) {
      map = JSON.parse(before.raw);
      if (!isRecord(map) || map.version !== 1
          || !stringMap(map.keyLabels) || !stringMap(map.labels)) return;
    }
    const labels = {
      ...FIELD_LABELS,
      ...Object.fromEntries(Object.entries(FIELD_LABELS)
        .filter(([path]) => path.startsWith('profile.'))
        .map(([path, label]) => [path.replace(/^profile\./, 'profileBackup.'), label])),
    };
    const changed = Object.entries(KEY_LABELS).some(([key, label]) => map.keyLabels[key] !== label)
      || Object.entries(labels).some(([key, label]) => map.labels[key] !== label);
    if (!changed) return;
    const next = {
      ...map,
      updatedAt: Date.now(),
      keyLabels: { ...map.keyLabels, ...KEY_LABELS },
      labels: { ...map.labels, ...labels },
    };
    // Preserve unrelated labels and refuse a changed/corrupt map; never roll it back.
    writeGuarded(storage, keys.keyLabelMap, before.raw, JSON.stringify(next));
  } catch {
    // A damaged, future-version, unavailable or full label map remains untouched.
  }
}

export class ProfileRepository {
  constructor() {
    this._baseline = null;
  }

  _context() {
    let projectId;
    try {
      projectId = getProjectId();
    } catch {
      return { ok: false, error: 'PROJECT_ID_UNAVAILABLE' };
    }
    if (typeof projectId !== 'string' || !UUID.test(projectId)) {
      return { ok: false, error: 'PROJECT_ID_UNAVAILABLE' };
    }
    try {
      const storage = globalThis.localStorage;
      if (!storage || typeof storage.getItem !== 'function' || typeof storage.setItem !== 'function') {
        return { ok: false, error: 'STORAGE_UNAVAILABLE' };
      }
      const keys = Object.fromEntries(Object.entries(PROFILE_STORAGE_KEYS)
        .map(([name, suffix]) => [name, `pm:${projectId}:${suffix}`]));
      return { ok: true, storage, keys, projectId };
    } catch {
      return { ok: false, error: 'STORAGE_UNAVAILABLE' };
    }
  }

  _accept(context, raw, profile, recovery = false, backupRaw = null) {
    this._baseline = {
      projectId: context.projectId, raw, revision: profile.revision,
      receipts: [...profile.receipts], recovery, backupRaw,
    };
    registerLabels(context.storage, context.keys);
    return { ok: true, profile };
  }

  _readHealthyBackup(context) {
    const stored = read(context.storage, context.keys.profileBackup);
    if (!stored.ok) return failure(stored.error);
    if (stored.raw === null) return { ok: true, raw: null, profile: null };
    const decoded = decode(stored.raw);
    // Do not reinterpret, overwrite or recover a malformed/future backup.
    if (decoded.kind !== 'current') return failure('BACKUP_REQUIRES_CONFIRMATION');
    return { ok: true, raw: stored.raw, profile: decoded.profile };
  }

  _backupHealthy(context, primaryRaw) {
    const backup = this._readHealthyBackup(context);
    if (!backup.ok) return backup;
    const primary = read(context.storage, context.keys.profile);
    if (!primary.ok) return failure(primary.error);
    if (primary.raw !== primaryRaw) return failure('VERSION_CONFLICT');
    if (backup.raw === primaryRaw) return { ok: true };
    const source = decode(primaryRaw);
    if (source.kind !== 'current') return failure('INVALID_PROFILE');
    if (backup.profile && (backup.profile.revision > source.profile.revision
        || (backup.profile.revision === source.profile.revision
          && JSON.stringify(backup.profile) !== JSON.stringify(source.profile)))) {
      return failure('VERSION_CONFLICT');
    }
    // A healthy previous-version backup may advance, but only from the exact
    // bytes observed. The separate corrupt-raw backup never rotates.
    const written = writeGuarded(context.storage, context.keys.profileBackup, backup.raw, primaryRaw);
    return written.ok ? { ok: true } : failure('BACKUP_FAILED');
  }

  _backupCorrupt(context, raw, schemaVersion) {
    const { storage, keys, projectId } = context;
    const existing = read(storage, keys.profileCorruptBackup);
    if (!existing.ok) return failure('BACKUP_FAILED');
    if (existing.raw !== null) {
      try {
        const backup = JSON.parse(existing.raw);
        if (isRecord(backup) && backup.version === 1 && backup.projectId === projectId
            && backup.sourceKey === PROFILE_STORAGE_KEYS.profile && backup.raw === raw) {
          return { ok: true };
        }
      } catch {
        // A malformed backup is still user data, not permission to overwrite it.
      }
      return failure('BACKUP_REQUIRES_CONFIRMATION');
    }
    const envelope = JSON.stringify({
      version: 1,
      projectId,
      sourceKey: PROFILE_STORAGE_KEYS.profile,
      sourceSchemaVersion: schemaVersion ?? null,
      createdAt: Date.now(),
      raw,
    });
    const written = writeGuarded(storage, keys.profileCorruptBackup, null, envelope);
    return written.ok ? { ok: true } : failure('BACKUP_FAILED');
  }

  load() {
    // Failed loads must not leave an older writable baseline behind.
    this._baseline = null;
    const context = this._context();
    if (!context.ok) return failure(context.error);
    const stored = read(context.storage, context.keys.profile);
    if (!stored.ok) return failure(stored.error);
    if (stored.raw === null) {
      const backup = this._readHealthyBackup(context);
      if (!backup.ok) return backup;
      if (backup.profile) {
        return {
          ...this._accept(context, null, backup.profile, true, backup.raw),
          message: '主存档缺失，已读取上次有效备份；提交成功后才会恢复主存档。',
        };
      }
      let fresh;
      try { fresh = snapshot(createProfile()); } catch { /* Report invalid defaults below. */ }
      if (!fresh || fresh.profile.revision !== 0) return failure('INVALID_PROFILE');
      return this._accept(context, null, fresh.profile);
    }
    const decoded = decode(stored.raw);
    if (decoded.kind === 'future') return failure('FUTURE_VERSION');
    if (decoded.kind === 'current') return this._accept(context, stored.raw, decoded.profile);

    const backup = this._backupCorrupt(context, stored.raw, decoded.schemaVersion);
    if (!backup.ok) return backup;
    if (decoded.kind === 'unsupported') return failure('BACKUP_REQUIRES_CONFIRMATION');
    const healthy = this._readHealthyBackup(context);
    if (!healthy.ok) return healthy;
    let recovered = healthy.profile;
    if (!recovered) {
      let fresh;
      try { fresh = snapshot(createProfile()); } catch { /* Never replace data with invalid defaults. */ }
      if (!fresh || fresh.profile.revision !== 0) return failure('INVALID_PROFILE');
      recovered = fresh.profile;
    }
    const unchanged = read(context.storage, context.keys.profile);
    if (!unchanged.ok) return failure(unchanged.error);
    if (unchanged.raw !== stored.raw) return failure('VERSION_CONFLICT');
    const result = this._accept(context, stored.raw, recovered, true, healthy.raw);
    return {
      ...result,
      message: healthy.profile
        ? '损坏原文已安全备份，已读取上次有效进度；仅提交成功后才会替换损坏主存档。'
        : '损坏存档原文已安全备份，当前提供待恢复的新档；仅提交成功后才会替换损坏存档。',
    };
  }

  commit(profile, txId) {
    if (!validTxId(txId)) return failure('INVALID_TX_ID');
    const context = this._context();
    if (!context.ok) return failure(context.error);
    const stored = read(context.storage, context.keys.profile);
    if (!stored.ok) return failure(stored.error);
    const decoded = stored.raw === null ? null : decode(stored.raw);
    if (decoded?.kind === 'future') return failure('FUTURE_VERSION');
    // Deduplicate before checking the caller's stale revision or payload. Return
    // the ACTUAL stored profile, including any subsequent successful commands.
    if (decoded?.kind === 'current' && decoded.profile.receipts.includes(txId)) {
      return this._accept(context, stored.raw, decoded.profile);
    }
    const input = snapshot(profile);
    if (!input) return failure('INVALID_PROFILE');
    let baseline = this._baseline;
    if (!baseline) {
      if (stored.raw !== null) return failure('LOAD_REQUIRED');
      const backup = this._readHealthyBackup(context);
      if (!backup.ok) return backup;
      if (backup.profile) return failure('LOAD_REQUIRED');
      // A repository may create its very first profile without an earlier load.
      baseline = {
        projectId: context.projectId, raw: null, revision: 0,
        receipts: [], recovery: false, backupRaw: null,
      };
    }
    if (baseline.projectId !== context.projectId || baseline.raw !== stored.raw
        || input.profile.revision !== baseline.revision
        || (decoded?.kind === 'current' && decoded.profile.revision !== baseline.revision)) {
      return failure('VERSION_CONFLICT');
    }
    if (baseline.recovery || stored.raw === null) {
      const backup = this._readHealthyBackup(context);
      if (!backup.ok) return backup;
      if (backup.raw !== baseline.backupRaw) return failure('VERSION_CONFLICT');
    }
    if (baseline.recovery && stored.raw !== null) {
      const backup = this._backupCorrupt(context, stored.raw, decoded.schemaVersion);
      if (!backup.ok) return backup;
    }
    if (baseline.recovery && baseline.receipts.includes(txId)) {
      // A receipt in a recovered healthy backup must not be applied a second
      // time. Restore those exact successful bytes, without a new revision.
      const restored = writeGuarded(context.storage, context.keys.profile, baseline.raw, baseline.backupRaw);
      if (restored.ok) {
        return this._accept(context, baseline.backupRaw, decode(baseline.backupRaw).profile);
      }
      return failure(restored.error);
    }
    if (baseline.revision >= Number.MAX_SAFE_INTEGER) return failure('REVISION_OVERFLOW');
    // Receipts are append-only repository state, not caller-editable rewards.
    const previousReceipts = decoded?.kind === 'current' ? decoded.profile.receipts : baseline.receipts;
    if (input.profile.receipts.length !== previousReceipts.length
        || input.profile.receipts.some((receipt, index) => receipt !== previousReceipts[index])) {
      return failure('INVALID_PROFILE');
    }
    const next = snapshot({
      ...input.profile,
      revision: baseline.revision + 1,
      receipts: [...previousReceipts, txId],
    });
    if (!next) return failure('INVALID_PROFILE');
    if (decoded?.kind === 'current') {
      const backup = this._backupHealthy(context, stored.raw);
      if (!backup.ok) return backup;
    }
    const written = writeGuarded(context.storage, context.keys.profile, baseline.raw, next.raw);
    if (written.ok) return this._accept(context, next.raw, next.profile);
    if (typeof written.raw === 'string') {
      const actual = decode(written.raw);
      if (actual.kind === 'current' && actual.profile.receipts.includes(txId)) {
        return this._accept(context, written.raw, actual.profile);
      }
    }
    // Keep the baseline for retryable failures, never reset or silently rebase.
    return failure(written.error);
  }
}
