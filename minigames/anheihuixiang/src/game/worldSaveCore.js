/**
 * 存档 / 云端负载 / 检查点快照的纯序列化内核。
 *
 * 这里只放不读写 WorldSystem 运行态（world / profile / run / 事件总线 / 飘字特效）、
 * 不修改传入档案的纯函数；输入为槽位档案快照，输出可序列化对象或解析结果。
 * 主文件负责状态回写、本地/云端 I/O、toast 与事件广播。
 * 本模块不反向引用 world.js，避免循环依赖。
 */
import { PROFILE_VERSION, sanitizeProfile } from './player.js';
import { CLASS_BY_ID } from './data/classes.js';
import { sanitizeSharedStash } from './sharedStash.js';
import { serializeBlessingRuntime } from './blessings.js';
import { clamp } from './data/core.js';
import { MAX_SLOT_COUNT, emptySlots } from './worldUtils.js';

export const SLOTS_VERSION = 3;

/** 本地角色槽存档的可序列化快照（version 3）。 */
export function buildSlotsSaveSnapshot({ activeSlot, savedProfiles, sharedStash, savedAt }) {
    return {
        version: SLOTS_VERSION,
        savedAt,
        activeSlot,
        slots: savedProfiles,
        sharedStash,
    };
}

/** 云端上传负载：与本地槽位快照同结构，序列化为字符串。 */
export function serializeCloudPayloadSnapshot({ activeSlot, savedProfiles, sharedStash }) {
    return JSON.stringify(buildSlotsSaveSnapshot({ activeSlot, savedProfiles, sharedStash, savedAt: Date.now() }));
}

/** 解析云端负载文本；非字符串 / JSON 非法 / 缺 slots 数组返回 null。 */
export function parseCloudPayloadSnapshot(text) {
    if (!text || typeof text !== 'string') return null;
    let parsed;
    try { parsed = JSON.parse(text); } catch { return null; }
    if (!parsed || !Array.isArray(parsed.slots)) return null;
    return parsed;
}

// 不能让损坏的槽静默变为空槽，或把未知职业清洗成法师后再写回。
export function validSlotsPayload(payload) {
    const supported = (v, max) => v == null || (Number.isInteger(v) && v >= 0 && v <= max);
    return Array.isArray(payload?.slots) && payload.slots.length > 0
        && payload.slots.length <= MAX_SLOT_COUNT && supported(payload.version, SLOTS_VERSION)
        && (payload.sharedStash == null || Array.isArray(payload.sharedStash))
        && payload.slots.every(p => p === null || (p && typeof p.classId === 'string'
            && Object.prototype.hasOwnProperty.call(CLASS_BY_ID, p.classId)
            && supported(p.version, PROFILE_VERSION)
            && (p.inventory == null || Array.isArray(p.inventory))
            && (p.stash == null || Array.isArray(p.stash))));
}

export function needsSlotMigration(payload) {
    return payload.version !== SLOTS_VERSION || !payload.sharedStash
        || payload.slots.some(p => p && (p.version !== PROFILE_VERSION || !p.stackInventory
            || !p.worldstone || !p.settings || !p.quest || !p.blessingCodex || !p.skillBranches));
}

/** 本地与云端共用整份校验；在完整清洗成功后才发布新状态。 */
export function normalizeCloudPayload(payload) {
    if (!validSlotsPayload(payload)) return null;
    const slots = emptySlots();
    payload.slots.slice(0, MAX_SLOT_COUNT).forEach((profile, index) => {
        slots[index] = sanitizeProfile(profile);
    });
    return {
        slots,
        activeSlot: clamp(Math.round(Number(payload.activeSlot) || 0), 0, MAX_SLOT_COUNT - 1),
        sharedStash: sanitizeSharedStash(payload.sharedStash),
    };
}

/** 第一个空槽位；槽位全满返回 -1。 */
export function findFirstEmptySlot(savedProfiles, maxSlots) {
    for (let slot = 0; slot < maxSlots; slot++) {
        if (!savedProfiles[slot]) return slot;
    }
    return -1;
}

/** 角色槽在菜单/营地展示用的条目元数据（不含付费钱包读取）。 */
export function buildSlotMetaEntries(savedProfiles, maxSlots) {
    return savedProfiles.slice(0, MAX_SLOT_COUNT).map((profile, slot) => ({
        slot,
        unlocked: slot < maxSlots,
        empty: !profile,
        classId: profile?.classId || '',
        level: profile?.level || 0,
        maxDepth: profile?.maxDepth || 0,
        gold: profile?.gold || 0,
        deaths: profile?.deaths || 0,
    }));
}

/** 收集一次检查点写入所需的最小运行快照（不含地图 / 怪物 / 掉落）。 */
export function collectCheckpointSnapshot(run, { depth, seed, source }) {
    const maxLife = Math.max(1, Number(run.stats?.maxLife) || 1);
    const maxMana = Math.max(1, Number(run.stats?.maxMana) || 1);
    return {
        depth,
        seed,
        blessings: serializeBlessingRuntime(run.blessings),
        skillBranches: run.skillBranches,
        hpRatio: run.player.hp / maxLife,
        manaRatio: run.player.mana / maxMana,
        source,
        savedAt: Date.now(),
    };
}
