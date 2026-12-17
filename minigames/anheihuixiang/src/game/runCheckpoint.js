/**
 * 层间检查点：只保存恢复本层所需的最小运行状态。
 *
 * 不保存完整角色快照，也不保存地图/怪物/掉落；恢复时使用当前角色存档，
 * 由同一种子重新生成该层，角色在检查点之后获得的装备、金币与等级仍然保留。
 * 每个角色槽最多一份检查点，成功恢复后清除，避免反复刷新刷同一层。
 */
import { loadJson, saveJson, removeSave } from '../core/save.js';

const KEY = 'darkEchoRunCheckpoint';
const VERSION = 1;
const MAX_SLOTS = 6;
const MAX_BLESSINGS = 20;

function emptyStore() {
    return { version: VERSION, slots: {} };
}

function loadStore() {
    const raw = loadJson(KEY, null);
    if (!raw || raw.version !== VERSION || !raw.slots || typeof raw.slots !== 'object') return emptyStore();
    return raw;
}

function validSlot(slot) {
    const n = Number(slot);
    return Number.isInteger(n) && n >= 0 && n < MAX_SLOTS;
}

function ratio(value) {
    const n = Number(value);
    return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 1;
}

function sanitizeBlessings(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const instances = Array.isArray(raw.instances) ? raw.instances.slice(0, MAX_BLESSINGS) : [];
    return {
        version: 1,
        seed: Number(raw.seed) >>> 0,
        depth: Math.max(1, Math.round(Number(raw.depth) || 1)),
        clockMs: Math.max(0, Math.round(Number(raw.clockMs) || 0)),
        stats: raw.stats && typeof raw.stats === 'object' ? raw.stats : {},
        instances: instances.map((entry) => ({
            uid: String(entry?.uid || '').slice(0, 96),
            id: String(entry?.id || '').slice(0, 64),
            rank: Math.max(1, Math.round(Number(entry?.rank) || 1)),
            source: String(entry?.source || 'checkpoint').slice(0, 32),
            acquiredDepth: Math.max(1, Math.round(Number(entry?.acquiredDepth) || 1)),
            timers: entry?.timers && typeof entry.timers === 'object' ? entry.timers : {},
        })),
    };
}

export function saveRunCheckpoint(slot, payload = {}) {
    if (!validSlot(slot)) return { ok: false, reason: 'invalid_slot' };
    const depth = Math.round(Number(payload.depth));
    if (!Number.isFinite(depth) || depth < 1 || depth > 999) return { ok: false, reason: 'invalid_depth' };
    const seed = Number(payload.seed);
    if (!Number.isFinite(seed) || seed < 0) return { ok: false, reason: 'invalid_seed' };
    const store = loadStore();
    const branches = payload.skillBranches && typeof payload.skillBranches === 'object' && !Array.isArray(payload.skillBranches)
        ? Object.fromEntries(Object.entries(payload.skillBranches)
            .filter(([, v]) => typeof v === 'string')
            .map(([k, v]) => [String(k).slice(0, 40), v.slice(0, 40)]))
        : null;
    store.slots[String(slot)] = {
        version: VERSION,
        depth,
        seed: seed >>> 0,
        blessings: sanitizeBlessings(payload.blessings),
        skillBranches: branches,
        hpRatio: ratio(payload.hpRatio),
        manaRatio: ratio(payload.manaRatio),
        source: payload.source === 'descend' ? 'descend' : 'expedition',
        savedAt: Math.max(0, Math.round(Number(payload.savedAt) || Date.now())),
    };
    return saveJson(KEY, store);
}

export function loadRunCheckpoint(slot) {
    if (!validSlot(slot)) return null;
    const store = loadStore();
    const raw = store.slots[String(slot)];
    if (!raw || raw.version !== VERSION) return null;
    const depth = Math.round(Number(raw.depth));
    if (!Number.isFinite(depth) || depth < 1 || depth > 999) return null;
    const seed = Number(raw.seed);
    if (!Number.isFinite(seed) || seed < 0) return null;
    return {
        version: VERSION,
        depth,
        seed: seed >>> 0,
        blessings: sanitizeBlessings(raw.blessings),
        skillBranches: raw.skillBranches && typeof raw.skillBranches === 'object' && !Array.isArray(raw.skillBranches)
            ? raw.skillBranches : null,
        hpRatio: ratio(raw.hpRatio),
        manaRatio: ratio(raw.manaRatio),
        source: raw.source === 'descend' ? 'descend' : 'expedition',
        savedAt: Math.max(0, Math.round(Number(raw.savedAt) || 0)),
    };
}

export function loadRunCheckpointSummary(slot) {
    const checkpoint = loadRunCheckpoint(slot);
    if (!checkpoint) return null;
    return {
        depth: checkpoint.depth,
        savedAt: checkpoint.savedAt,
        source: checkpoint.source,
        blessingCount: checkpoint.blessings?.instances?.length || 0,
    };
}

export function clearRunCheckpoint(slot) {
    if (!validSlot(slot)) return { ok: false, reason: 'invalid_slot' };
    const store = loadStore();
    if (!store.slots[String(slot)]) return { ok: true, reason: '' };
    delete store.slots[String(slot)];
    if (!Object.keys(store.slots).length) return removeSave(KEY);
    return saveJson(KEY, store);
}

export function clearAllRunCheckpoints() {
    return removeSave(KEY);
}
