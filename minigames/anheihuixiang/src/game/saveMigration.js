import { createPlatform } from '../../vendor/platform/index.js';
import { host } from '../platformHost.js';
import { findForeignSaveKeys } from '../core/save.js';
import { SAVE_KEY, SAVE_SLOTS_KEY } from './worldUtils.js';
import {
    buildSlotsSaveSnapshot, needsSlotMigration, normalizeCloudPayload, validSlotsPayload,
} from './worldSaveCore.js';

const { storage } = createPlatform({ host });
export const MIGRATION_BACKUP = `${SAVE_SLOTS_KEY}.beforeMigration`;
export const CLOUD_BACKUP = `${SAVE_SLOTS_KEY}.beforeCloud`;

function asSlots(data, single) {
    return single ? { slots: [data], activeSlot: 0 } : data;
}

// 旧前缀只读。迁移提交前不删除唯一副本，也不让单角色别名覆盖损坏的多槽档。
function foreignSource(key) {
    let best = null;
    let score = -1;
    for (const { raw } of findForeignSaveKeys(key)) {
        let data;
        try { data = JSON.parse(raw); } catch { continue; }
        const payload = asSlots(data, key === SAVE_KEY);
        if (!validSlotsPayload(payload)) continue;
        const weight = payload.slots.filter(Boolean).length * 1e13
            + (Number(data.savedAt || data.level) || 0);
        if (weight > score) {
            score = weight;
            best = { raw, data, foreign: true };
        }
    }
    return best;
}

export async function backupBeforeChange(key, raw) {
    const result = await storage.set(key, raw);
    if (!result.ok) return result;
    const check = await storage.get(key);
    return check.ok && check.raw === raw ? result : { ok: false, reason: 'backup_failed' };
}

// 只在损坏原文已另存、用户再次确认后调用。单角色副本必须明确提示只恢复一个槽。
export async function recoveryCandidate() {
    for (const key of [CLOUD_BACKUP, MIGRATION_BACKUP, SAVE_KEY]) {
        const saved = await storage.get(key);
        if (!saved.ok || !saved.data) continue;
        const payload = asSlots(saved.data, !Array.isArray(saved.data.slots));
        if (!validSlotsPayload(payload) || !payload.slots.some(Boolean)) continue;
        try {
            const normalized = normalizeCloudPayload(payload);
            return { key, normalized, count: normalized.slots.filter(Boolean).length };
        } catch { /* 继续找可恢复的副本。 */ }
    }
    return null;
}

export async function loadLocalSlots(normalize = normalizeCloudPayload) {
    const current = await storage.get(SAVE_SLOTS_KEY);
    let source = current;
    let key = SAVE_SLOTS_KEY;
    if (current.reason === 'missing') {
        source = foreignSource(key);
        if (!source) {
            key = SAVE_KEY;
            source = await storage.get(key);
            if (source.reason === 'missing') source = foreignSource(key);
        }
    }
    if (!source) return { ok: true, empty: true };
    if (source.ok === false) return { ...source, key };
    const payload = asSlots(source.data, key === SAVE_KEY);
    if (!validSlotsPayload(payload)) return { ok: false, reason: 'invalid_slots' };
    const migrate = source.foreign || key === SAVE_KEY || needsSlotMigration(payload);
    if (migrate) {
        const backup = await backupBeforeChange(MIGRATION_BACKUP, source.raw);
        if (!backup.ok) return backup;
    }
    try {
        const normalized = normalize(payload);
        if (!normalized) return { ok: false, reason: 'invalid_slots' };
        // 迁移不等同于玩家刚刚存档，不能用当前时间抢占较新的云档。
        const savedAt = Number(payload.savedAt) || 0;
        if (migrate) {
            const snapshot = buildSlotsSaveSnapshot({ ...normalized, savedProfiles: normalized.slots, savedAt });
            const raw = JSON.stringify(snapshot);
            const latest = await storage.get(SAVE_SLOTS_KEY);
            if (!latest.ok || latest.raw !== current.raw) return { ok: false, reason: 'save_changed' };
            // 唯一提交点：整份序列化成功后单键原子写入；失败不需要第二次写入来回滚。
            const written = await storage.set(SAVE_SLOTS_KEY, raw);
            if (!written.ok) return written;
        }
        return { ok: true, normalized, savedAt, migrated: migrate };
    } catch {
        return { ok: false, reason: 'migration_failed' };
    }
}
