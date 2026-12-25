/**
 * 目标系统底座：档案清洗/迁移、远征任务骨架、事实消费与去重，
 * 以及 S02.2 的世界交互对象存储/选择/提交/引导生命周期。
 *
 * 本模块仍不生成支线、不发奖励、不写首通；交互成功只改对象状态并
 * 由 world.emitQuestFact 发出一条 interact.committed 事实。
 */
import { clamp } from './data/core.js';
import { diagnostics } from './stageDiagnostics.js';
import {
    materialKey, rollDropItem, rollGem, rollRune, sanitizeItem, stackItemFromMaterialKey,
} from './itemFactory.js';
import { TUNING } from '../config/tuning.js';
import {
    QUEST_LIMITS, QUEST_MODE, QUEST_PROFILE_VERSION, QUEST_RUN_VERSION,
    QUEST_FRAGMENT_KEYS, QUEST_FACT_ORIGINS, QUEST_FACT_TYPES, TUTORIAL_END_HINT,
    QUEST_INTERACT, QUEST_OBJECT_ROLES, QUEST_TARGET_STATES, QUEST_PENDING_KINDS,
    QUEST_MAIN_D1, QUEST_SIDE_D1, QUEST_TARGET_KINDS,
    QUEST_SIDE_STATES, QUEST_SIDE_TEMPLATES, QUEST_SIDE_LIMITS, QUEST_SIDE_BY_TEMPLATE,
    sideTemplateById, sideTemplateByKey, availableSideTemplates,
    chapterForDepth, isChapterEndDepth, chapterReceiptKey, ritualForDepth, bossKeyForDepth,
    chapterHasSeal, chapterRewardDeferred, QUEST_TITLE_FINALE, QUEST_ENDLESS_UNLOCK_DEPTH,
    mainReceiptKey, sideReceiptKey, mainRewardGold, sideRewardGold,
    isCoveredDepth,
    defaultQuestProfile, questModeForDepth,
} from './data/quests.js';
import { rewardPreview, chapterTimeline, sealSlots } from './guidance.js';

function asText(value, max = QUEST_LIMITS.payloadTextLimit) {
    if (typeof value !== 'string') return '';
    return value.slice(0, max);
}

function textList(raw, limit, max = 64) {
    const out = [];
    const seen = new Set();
    for (const entry of Array.isArray(raw) ? raw : []) {
        const text = asText(entry, max);
        if (!text || seen.has(text)) continue;
        seen.add(text);
        out.push(text);
        if (out.length >= limit) break;
    }
    return out;
}

function sanitizeChapters(raw) {
    const out = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    const keys = Object.keys(raw).slice(0, 20);
    for (const key of keys) {
        const id = asText(key, 16);
        const value = raw[key];
        if (!id || !value || typeof value !== 'object' || Array.isArray(value)) continue;
        const entry = {};
        for (const flag of ['cleared', 'rewardClaimed', 'echoTaken']) {
            if (value[flag] === true) entry[flag] = true;
        }
        if (Object.keys(entry).length) out[id] = entry;
    }
    return out;
}

function sanitizeReceipts(raw) {
    const out = [];
    const seen = new Set();
    for (const entry of Array.isArray(raw) ? raw : []) {
        const key = asText(entry, QUEST_LIMITS.payloadTextLimit);
        if (!key || seen.has(key)) continue;
        seen.add(key);
        out.push(key);
        if (out.length >= QUEST_LIMITS.receiptLimit) break;
    }
    return out;
}

/** S07.3：二选一选项既兼容旧文本，也保存装备/材料/金币的真实承载。 */
function sanitizeChoiceOptions(raw) {
    const out = [];
    const seen = new Set();
    const list = Array.isArray(raw) ? raw : [];
    for (let index = 0; index < list.length && out.length < 8; index++) {
        const entry = list[index];
        if (typeof entry === 'string') {
            const label = asText(entry, 120);
            if (!label) continue;
            const id = `opt${index + 1}`;
            if (seen.has(id)) continue;
            seen.add(id);
            out.push({ id, kind: 'text', label });
            continue;
        }
        if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
        const id = asText(entry.id, 32) || `opt${index + 1}`;
        if (seen.has(id)) continue;
        const rawKind = asText(entry.kind, 16);
        const kind = ['item', 'material', 'gold', 'text'].includes(rawKind) ? rawKind : 'text';
        let label = asText(entry.label, 120);
        const option = { id, kind, label };
        if (kind === 'item') {
            const item = sanitizeItem(entry.item);
            if (!item) continue;
            option.item = item;
            if (!option.label) option.label = item.name;
        } else if (kind === 'material') {
            const key = asText(entry.materialKey, 64);
            if (!key || !stackItemFromMaterialKey(key)) continue;
            option.materialKey = key;
            option.count = clamp(Math.round(Number(entry.count) || 1), 1, 99);
            if (!option.label) option.label = stackItemFromMaterialKey(key)?.name || key;
        } else if (kind === 'gold') {
            option.amount = clamp(Math.round(Number(entry.amount) || 0), 1, 999999);
            if (!option.label) option.label = `${option.amount} 金币`;
        }
        if (!option.label) option.label = option.id;
        seen.add(id);
        out.push(option);
    }
    return out;
}

function sanitizePending(raw, depthCap) {
    const out = [];
    const seen = new Set();
    const kinds = Object.values(QUEST_PENDING_KINDS);
    for (const entry of Array.isArray(raw) ? raw : []) {
        if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
        const id = asText(entry.id, 64);
        if (!id || !kinds.includes(entry.kind) || seen.has(id)) continue;
        const kind = entry.kind;
        const pending = {
            id,
            kind,
            sourceKey: asText(entry.sourceKey, QUEST_LIMITS.payloadTextLimit),
            depth: clamp(Math.round(Number(entry.depth) || 1), 1, depthCap),
            createdAt: Math.max(0, Math.round(Number(entry.createdAt) || 0)),
        };
        if (kind === QUEST_PENDING_KINDS.ITEM) {
            const item = sanitizeItem(entry.item);
            // 损坏的装备项只丢这一条，不阻塞其余待领取。
            if (!item) continue;
            pending.item = item;
        } else if (kind === QUEST_PENDING_KINDS.POTION) {
            const potionKind = entry.potionKind === 'mp' ? 'mp' : (entry.potionKind === 'hp' ? 'hp' : '');
            if (!potionKind) continue;
            pending.potionKind = potionKind;
            pending.count = clamp(Math.round(Number(entry.count) || 1), 1, 99);
        } else if (kind === QUEST_PENDING_KINDS.MATERIAL) {
            const key = asText(entry.materialKey, 64);
            // 只接受能还原为真实堆叠材料的键，避免伪造奖励类型。
            if (!key || !stackItemFromMaterialKey(key)) continue;
            pending.materialKey = key;
            pending.count = clamp(Math.round(Number(entry.count) || 1), 1, 99);
        } else {
            pending.options = sanitizeChoiceOptions(entry.options);
            if (!pending.options.length) continue;
        }
        seen.add(id);
        out.push(pending);
        if (out.length >= QUEST_LIMITS.pendingLimit) break;
    }
    return out;
}

/** 旧 maxDepth 只表示解锁深度；首通记录取最大值后也应保证下一层解锁。永不降低、不越界。 */
export function reconcileMaxDepth(rawMaxDepth, firstClears) {
    const cap = TUNING.monster.maxDepth;
    const base = clamp(Math.round(Number(rawMaxDepth) || 1), 1, cap);
    const maxClear = Array.isArray(firstClears) && firstClears.length ? Math.max(...firstClears) : 0;
    return clamp(Math.max(base, maxClear + 1), 1, cap);
}

/**
 * 无尽里程碑保底：15 / 20 / 25 / 30 层固定节点，30 层之后每 5 层一档（35/40/…）。
 * 返回该层的里程碑定义；非里程碑层返回 null。
 */
export function milestoneForDepth(depth) {
    const d = Math.round(Number(depth) || 0);
    if (!Number.isFinite(d) || d <= 0) return null;
    const fixed = [15, 20, 25, 30];
    if (fixed.includes(d)) {
        return { depth: d, tier: fixed.indexOf(d) + 1, label: `无尽里程碑 · 第 ${d} 层` };
    }
    if (d > 30 && d % 5 === 0) {
        return { depth: d, tier: Math.floor(d / 5), label: `无尽里程碑 · 第 ${d} 层` };
    }
    return null;
}

/** 纯函数、白名单、幂等。未识别的 quest 版本只降级为 legacy/compat='future'，
 * 不崩溃、不扣角色资产，也不伪造首通或凭据。 */
export function sanitizeQuestProfile(raw, options = {}) {
    const depthCap = TUNING.monster.maxDepth;
    const inputMaxDepth = clamp(Math.round(Number(options.maxDepth) || 1), 1, depthCap);
    const quest = defaultQuestProfile();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return quest;
    const version = Math.round(Number(raw.version) || 0);
    if (version > QUEST_PROFILE_VERSION || raw.compat === 'future') {
        // 幂等：输出仍带 compat='future'，再次清洗不会“恢复”为 current。
        quest.compat = 'future';
        return quest;
    }
    quest.chapters = sanitizeChapters(raw.chapters);
    for (const key of QUEST_FRAGMENT_KEYS) {
        quest.fragments[key] = raw.fragments?.[key] === true;
    }
    const clearSet = new Set();
    for (const entry of Array.isArray(raw.firstClears) ? raw.firstClears : []) {
        const depth = Math.round(Number(entry));
        if (!Number.isFinite(depth)) continue;
        clearSet.add(clamp(depth, 1, depthCap));
    }
    quest.firstClears = [...clearSet].sort((a, b) => a - b);
    quest.receipts = sanitizeReceipts(raw.receipts);
    quest.pending = sanitizePending(raw.pending, inputMaxDepth);
    quest.echo = {
        stacks: clamp(Math.round(Number(raw.echo?.stacks) || 0), 0, QUEST_LIMITS.echoMaxStacks),
    };
    quest.titles = textList(raw.titles, 20);
    quest.endless = { unlocked: raw.endless?.unlocked === true };
    quest.seenHints = textList(raw.seenHints, QUEST_LIMITS.seenHintLimit);
    quest.dismissedHints = textList(raw.dismissedHints, QUEST_LIMITS.seenHintLimit);
    quest.history = textList(raw.history, QUEST_LIMITS.historyLimit);
    quest.codex = textList(raw.codex, QUEST_LIMITS.codexLimit);
    quest.saveState = raw.saveState === 'dirty' ? 'dirty' : 'clean';
    quest.compat = 'current';
    return quest;
}

/** 档案中的教学已完成/跳过提示；由 player.sanitizeProfile 调用，纯函数式返回新数组。 */
export function withTutorialEndHint(quest, tutorialStep) {
    if (!quest || (tutorialStep !== 'done' && tutorialStep !== 'skipped')) return quest;
    if (quest.seenHints.includes(TUTORIAL_END_HINT)) return quest;
    quest.seenHints = [...quest.seenHints, TUTORIAL_END_HINT].slice(-QUEST_LIMITS.seenHintLimit);
    return quest;
}

export function createQuestProfile() {
    return defaultQuestProfile();
}

/** 远征任务骨架；run 不持久化，facts 的实体集合随 run 销毁。 */
export function createRunQuestState(options = {}) {
    const depth = Math.max(1, Math.round(Number(options.depth) || 1));
    return {
        version: QUEST_RUN_VERSION,
        mode: options.mode || questModeForDepth(depth),
        runId: asText(options.runId, 120),
        clockMs: 0,
        facts: {
            seq: 0,
            processed: 0,
            last: null,
            keys: Object.create(null),
            keyCount: 0,
            duplicates: 0,
            rejected: 0,
            overflow: false,
        },
        counters: {
            monstersKilled: 0,
            bossesKilled: 0,
            itemsPicked: 0,
            playerDeaths: 0,
            playerLevelUps: 0,
            levelsGained: 0,
            interactionsCommitted: 0,
            targetsCompleted: 0,
            rewardsGranted: 0,
            dangerFailed: 0,
            duplicates: 0,
            rejected: 0,
        },
        targets: [],
        buffs: [],
        visitedRooms: [],
        uncommitted: [],
        mainActive: false,
        mainQuestUid: '',
        sideQuestUid: '',
        // S05 支线槽位/接取预算与用于晚接回填的本层事实汇总。
        sideSlots: [],
        sideAccepted: 0,
        sideExpired: 0,
        chapterReward: null,
        stats: {
            kills: {
                total: 0, byKey: Object.create(null), byRank: Object.create(null),
                byMod: Object.create(null),
            },
            itemsPicked: 0,
            runesPicked: 0,
            questPicked: Object.create(null),
            rooms: [],
            roomsNonBoss: 0,
            interactions: 0,
            deaths: 0,
            bossKills: 0,
            // S07.1 危险支线：Boss 交战/召唤只由真实事件推进，随 run 销毁。
            bossSummons: 0,
            bossEngagedAt: null,
        },
        lastSideAction: null,
        cleared: false,
        ended: false,
        endedReason: '',
    };
}

/** 只保留有界标量/字符串数组，杜绝把完整怪物、物品或世界对象带进事实。 */
export function boundFactPayload(payload) {
    const out = {};
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return out;
    for (const [rawKey, value] of Object.entries(payload)) {
        const key = asText(rawKey, 32);
        if (!key || !/^[A-Za-z0-9_]+$/.test(key)) continue;
        if (typeof value === 'string') out[key] = value.slice(0, QUEST_LIMITS.payloadTextLimit);
        else if (typeof value === 'number' && Number.isFinite(value)) out[key] = value;
        else if (typeof value === 'boolean') out[key] = value;
        else if (Array.isArray(value)) {
            out[key] = value.slice(0, QUEST_LIMITS.payloadArrayLimit)
                .map((entry) => (typeof entry === 'string' ? entry.slice(0, 64)
                    : (typeof entry === 'number' && Number.isFinite(entry) ? entry : null)))
                .filter((entry) => entry !== null);
        }
    }
    return out;
}

function factKey(fact) {
    const payload = fact.payload || {};
    const runId = fact.runId || '';
    switch (fact.type) {
        case QUEST_FACT_TYPES.MONSTER_KILLED:
            return payload.monsterId ? `${runId}:monster:${payload.monsterId}` : '';
        case QUEST_FACT_TYPES.BOSS_KILLED:
            return payload.bossId ? `${runId}:boss:${payload.bossId}` : '';
        case QUEST_FACT_TYPES.ITEM_PICKED:
            return payload.itemId ? `${runId}:item:${payload.itemId}` : '';
        case QUEST_FACT_TYPES.PLAYER_DIED:
            return `${runId}:died`;
        case QUEST_FACT_TYPES.PLAYER_LEVELED:
            return Number.isFinite(payload.to) ? `${runId}:leveled:${payload.to}` : `${runId}:leveled`;
        case QUEST_FACT_TYPES.INTERACT_COMMITTED:
            return payload.targetUid
                ? `${runId}:interact:${payload.targetUid}:${payload.stepKey || ''}`
                : '';
        case QUEST_FACT_TYPES.ROOM_VISITED:
            return Number.isFinite(payload.roomIndex) ? `${runId}:room:${payload.roomIndex}` : '';
        case QUEST_FACT_TYPES.DEPTH_CLEARED:
            return Number.isFinite(payload.depth) ? `${runId}:cleared:${payload.depth}` : '';
        case QUEST_FACT_TYPES.REWARD_GRANTED:
            return payload.receiptKey ? `${runId}:reward:${payload.receiptKey}` : '';
        case QUEST_FACT_TYPES.BOSS_ENGAGED:
            return payload.bossId ? `${runId}:bossEngaged:${payload.bossId}` : '';
        case QUEST_FACT_TYPES.BOSS_SUMMONED:
            return Number.isFinite(payload.summonIndex)
                ? `${runId}:bossSummon:${payload.bossId || ''}:${payload.summonIndex}`
                : '';
        default:
            return '';
    }
}

/** 来源排除与计数规则。返回 accepted/reason/counter。 */
function classifyFact(fact) {
    const payload = fact.payload || {};
    const tutorial = fact.origin === QUEST_FACT_ORIGINS.TUTORIAL || payload.tutorial === true;
    switch (fact.type) {
        case QUEST_FACT_TYPES.MONSTER_KILLED:
            if (tutorial) return { accepted: false, reason: 'tutorial_source' };
            return { accepted: true, counter: 'monstersKilled' };
        case QUEST_FACT_TYPES.BOSS_KILLED:
            if (tutorial) return { accepted: false, reason: 'tutorial_source' };
            return { accepted: true, counter: 'bossesKilled' };
        case QUEST_FACT_TYPES.ITEM_PICKED:
            if (tutorial) return { accepted: false, reason: 'tutorial_source' };
            if (fact.origin === QUEST_FACT_ORIGINS.REWARD || fact.origin === QUEST_FACT_ORIGINS.SERVICE
                || payload.origin === QUEST_FACT_ORIGINS.REWARD
                || payload.origin === QUEST_FACT_ORIGINS.SERVICE) {
                return { accepted: false, reason: 'non_loot_source' };
            }
            return { accepted: true, counter: 'itemsPicked' };
        case QUEST_FACT_TYPES.PLAYER_DIED:
            return { accepted: true, counter: 'playerDeaths' };
        case QUEST_FACT_TYPES.PLAYER_LEVELED:
            return { accepted: true, counter: 'playerLevelUps', levels: Math.max(0, Math.round(Number(payload.levels) || 0)) };
        case QUEST_FACT_TYPES.INTERACT_COMMITTED:
            // 已由 requestInteract 校验；事实层只按 runId+targetUid+stepKey 去重并计数。
            if (!payload.targetUid) return { accepted: false, reason: 'missing_target' };
            return { accepted: true, counter: 'interactionsCommitted' };
        case QUEST_FACT_TYPES.ROOM_VISITED:
            if (!Number.isFinite(payload.roomIndex)) return { accepted: false, reason: 'missing_room' };
            return { accepted: true, counter: '' };
        case QUEST_FACT_TYPES.DEPTH_CLEARED:
            // 通关事实只用于诊断与 UI，不反向驱动任务或奖励。
            return { accepted: true, counter: '' };
        case QUEST_FACT_TYPES.REWARD_GRANTED:
            // 凭据幂等由 receiptKey 保证；辅助事实本身不再驱动任何计数。
            if (!payload.receiptKey) return { accepted: false, reason: 'missing_receipt' };
            return { accepted: true, counter: '' };
        case QUEST_FACT_TYPES.BOSS_ENGAGED:
            if (!payload.bossId) return { accepted: false, reason: 'missing_boss' };
            return { accepted: true, counter: '' };
        case QUEST_FACT_TYPES.BOSS_SUMMONED:
            if (!payload.bossId) return { accepted: false, reason: 'missing_boss' };
            return { accepted: true, counter: '' };
        default:
            return { accepted: false, reason: 'unknown_type' };
    }
}

function asFinite(value, fallback = 0) {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
}

/**
 * 汇总本层已发生事实，供轻量/标准支线晚接回填。只记录有界键和计数，
 * 不保存完整怪物/物品对象；仅对已通过去重的事实调用。
 */
function applyFactStats(state, fact) {
    const stats = state?.stats;
    if (!stats) return;
    const payload = fact.payload || {};
    switch (fact.type) {
        case QUEST_FACT_TYPES.MONSTER_KILLED: {
            stats.kills.total++;
            const key = asText(payload.key, 48);
            if (key) stats.kills.byKey[key] = (stats.kills.byKey[key] || 0) + 1;
            const rank = asText(payload.rank, 16) || 'normal';
            stats.kills.byRank[rank] = (stats.kills.byRank[rank] || 0) + 1;
            for (const mod of Array.isArray(payload.eliteMods) ? payload.eliteMods : []) {
                const modKey = asText(mod, 32);
                if (modKey) stats.kills.byMod[modKey] = (stats.kills.byMod[modKey] || 0) + 1;
            }
            break;
        }
        case QUEST_FACT_TYPES.ITEM_PICKED: {
            stats.itemsPicked++;
            if (payload.kind === 'rune') stats.runesPicked = (stats.runesPicked || 0) + 1;
            const source = asText(payload.questSource, 24);
            if (source) stats.questPicked[source] = (stats.questPicked[source] || 0) + 1;
            break;
        }
        case QUEST_FACT_TYPES.ROOM_VISITED: {
            const index = Math.round(Number(payload.roomIndex));
            if (Number.isFinite(index) && !stats.rooms.includes(index)) {
                stats.rooms.push(index);
                if (payload.nonBoss === true) stats.roomsNonBoss++;
            }
            break;
        }
        case QUEST_FACT_TYPES.INTERACT_COMMITTED:
            stats.interactions++;
            break;
        case QUEST_FACT_TYPES.PLAYER_DIED:
            stats.deaths++;
            break;
        case QUEST_FACT_TYPES.BOSS_KILLED:
            stats.bossKills++;
            break;
        case QUEST_FACT_TYPES.BOSS_ENGAGED:
            if (stats.bossEngagedAt == null) stats.bossEngagedAt = Math.round(Number(fact.tMs) || 0);
            break;
        case QUEST_FACT_TYPES.BOSS_SUMMONED:
            stats.bossSummons = Math.max(stats.bossSummons || 0, Math.round(Number(payload.count) || 0));
            break;
        default:
            break;
    }
}

/**
 * 规范化一个世界交互对象。`available` 在 S02.2 由对象自身承载；S03 起
 * 由任务状态派生，渲染与结算仍读同一对象。对象不进入 groundItems。
 */
export function createInteractable(spec = {}) {
    const uid = asText(spec.uid, 160);
    if (!uid) return null;
    const roles = Object.values(QUEST_OBJECT_ROLES);
    const role = roles.includes(spec.role) ? spec.role : QUEST_OBJECT_ROLES.SERVICE;
    const state = spec.state === 'done' ? 'done'
        : (spec.state === 'channeling' ? 'channeling' : 'idle');
    const channelMs = clamp(Math.round(asFinite(spec.channelMs, QUEST_INTERACT.defaultChannelMs)), 0, 60000);
    return {
        uid,
        kind: asText(spec.kind, 48) || 'object',
        role,
        ownerQuestUid: asText(spec.ownerQuestUid, 160),
        x: asFinite(spec.x, 0),
        y: asFinite(spec.y, 0),
        radius: clamp(Math.round(asFinite(spec.radius, 16)), 4, 64),
        state,
        available: spec.available !== false,
        channelMs,
        stepKey: asText(spec.stepKey, 64) || 'step',
        // 祝福神殿等世界交互用显式优先级；未声明时仍按 rolePriority 排序。
        priority: Number.isFinite(spec.priority) ? clamp(Math.round(spec.priority), -100, 100) : null,
        shrineKind: asText(spec.shrineKind, 24) || '',
        ignoreLos: spec.ignoreLos === true,
        lastInteractAt: asFinite(spec.lastInteractAt, -1e9),
        committed: spec.committed === true || state === 'done',
        channelStartedAt: asFinite(spec.channelStartedAt, 0),
        channelUntil: asFinite(spec.channelUntil, 0),
        channelPlayerX: asFinite(spec.channelPlayerX, 0),
        channelPlayerY: asFinite(spec.channelPlayerY, 0),
        channelHp: asFinite(spec.channelHp, 0),
    };
}

export function ensureInteractables(run) {
    if (!run) return [];
    if (!Array.isArray(run.interactables)) run.interactables = [];
    return run.interactables;
}

export function addInteractable(run, spec) {
    if (!run) return { ok: false, reason: 'no_run' };
    const list = ensureInteractables(run);
    const target = createInteractable(spec);
    if (!target) return { ok: false, reason: 'invalid_target' };
    const existing = list.find((entry) => entry.uid === target.uid);
    if (existing) return { ok: false, reason: 'duplicate_uid', target: existing };
    if (list.length >= QUEST_INTERACT.objectLimit) return { ok: false, reason: 'object_limit' };
    list.push(target);
    return { ok: true, reason: '', target };
}

/** 只读投影：供预览观察/UI 提示使用，不回传完整内部对象。 */
export function interactableSnapshot(run, player = null, limit = 32) {
    return ensureInteractables(run).slice(0, limit).map((target) => ({
        uid: target.uid,
        kind: target.kind,
        role: target.role,
        ownerQuestUid: target.ownerQuestUid,
        state: target.state,
        available: target.available === true,
        committed: target.committed === true,
        stepKey: target.stepKey,
        radius: target.radius,
        x: Math.round(target.x * 10) / 10,
        y: Math.round(target.y * 10) / 10,
        distance: player ? Math.round(Math.hypot(target.x - player.x, target.y - player.y) * 10) / 10 : 0,
    }));
}

/** 收集通过距离/视线/可用性校验的对象候选；优先级与稳定排序见 rank。 */
export function objectInteractCandidates(run, player, options = {}) {
    const out = [];
    if (!run || !player) return out;
    const radius = clamp(asFinite(options.radius, QUEST_INTERACT.radius), 1, 1000);
    const canSee = typeof options.canSee === 'function' ? options.canSee : null;
    for (const target of ensureInteractables(run)) {
        if (!target.available || target.state !== 'idle') continue;
        const distance = Math.hypot(target.x - player.x, target.y - player.y);
        if (distance > radius + target.radius) continue;
        if (!target.ignoreLos && canSee && !canSee(target)) continue;
        out.push({
            type: 'object',
            priority: Number.isFinite(target.priority)
                ? target.priority
                : (QUEST_INTERACT.rolePriority[target.role] || 0),
            distance,
            key: target.uid,
            target,
        });
    }
    return out;
}

/** 优先级降序 → 距离升序 → targetUid 字典序，保证同优先级稳定选择。 */
export function rankInteractCandidates(candidates) {
    return candidates.slice().sort((a, b) => {
        const priority = (b.priority || 0) - (a.priority || 0);
        if (priority) return priority;
        const distance = (a.distance || 0) - (b.distance || 0);
        if (distance) return distance;
        const ka = String(a.key || '');
        const kb = String(b.key || '');
        return ka < kb ? -1 : (ka > kb ? 1 : 0);
    });
}

/**
 * 提交一次对象交互。成功只把对象标为 done/committed；计数器由事实消费增加，
 * 因此这里不写奖励、不写首通、不重复计数。channelMs>0 时先进入引导。
 */
export function commitInteractable(run, targetUid, nowMs, options = {}) {
    const state = run?.quests;
    if (!state || state.ended) return { ok: false, reason: 'no_run' };
    const target = ensureInteractables(run).find((entry) => entry.uid === targetUid);
    if (!target) return { ok: false, reason: 'not_found' };
    if (target.state === 'done' || target.committed) return { ok: false, reason: 'already_done' };
    if (!target.available) return { ok: false, reason: 'unavailable' };
    if (target.state === 'channeling') return { ok: false, reason: 'channeling' };
    const now = Math.max(0, Math.round(asFinite(nowMs, 0)));
    const cooldown = clamp(Math.round(asFinite(options.cooldownMs, QUEST_INTERACT.cooldownMs)), 0, 60000);
    if (now - target.lastInteractAt < cooldown) return { ok: false, reason: 'cooldown', targetUid };
    target.lastInteractAt = now;
    const base = {
        ok: true,
        targetUid: target.uid,
        kind: target.kind,
        role: target.role,
        stepKey: target.stepKey,
        committed: false,
        channeling: false,
    };
    if (target.channelMs > 0) {
        target.state = 'channeling';
        target.channelStartedAt = now;
        target.channelUntil = now + target.channelMs;
        target.channelPlayerX = run.player?.x || 0;
        target.channelPlayerY = run.player?.y || 0;
        target.channelHp = run.player?.hp || 0;
        return { ...base, channeling: true, channelMs: target.channelMs, channelUntil: target.channelUntil };
    }
    target.state = 'done';
    target.committed = true;
    return { ...base, committed: true };
}

/** 移动/攻击/受击/面板/死亡都会中断引导并归零，不保留部分进度。 */
export function cancelInteractChannels(run, reason = '') {
    let count = 0;
    for (const target of ensureInteractables(run)) {
        if (target.state !== 'channeling') continue;
        target.state = 'idle';
        target.channelUntil = 0;
        target.channelPlayerX = 0;
        target.channelPlayerY = 0;
        count++;
    }
    if (count && run?.quests) run.quests.lastChannelCancel = reason || 'cancelled';
    return count;
}

/** 推进引导；返回本帧完成的交互事实载荷，由 world 统一发送一条事实。 */
export function tickInteractChannels(run, options = {}) {
    const committed = [];
    const state = run?.quests;
    if (!state || state.ended) return committed;
    const player = run.player;
    const blocked = options.blocked === true;
    const now = Math.max(0, Math.round(asFinite(run.clockMs, 0)));
    for (const target of ensureInteractables(run)) {
        if (target.state !== 'channeling') continue;
        const moved = !player || Math.hypot(
            player.x - target.channelPlayerX,
            player.y - target.channelPlayerY,
        ) > 4;
        const hurt = !player || player.hp < target.channelHp - 0.01;
        if (blocked || !target.available || !player || player.dead || player.hp <= 0 || moved || hurt) {
            target.state = 'idle';
            target.channelUntil = 0;
            continue;
        }
        if (now < target.channelUntil) continue;
        target.state = 'done';
        target.committed = true;
        committed.push({
            targetUid: target.uid,
            kind: target.kind,
            role: target.role,
            stepKey: target.stepKey,
        });
    }
    return committed;
}

/* ------------------------------------------------------------------ */
/* 奖励凭据/待领取（S02.3 底座，S03 起由主线/支线共用）                */
/* ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ */
/* S03 第一层：主线、轻量支线、对象可用性与只读投影                    */
/* ------------------------------------------------------------------ */

function receiptSettled(profile, receiptKey) {
    if (!receiptKey) return false;
    const quest = profile?.quest || null;
    if (!quest) return false;
    return quest.receipts.includes(receiptKey)
        || quest.pending.some((entry) => entry?.sourceKey === receiptKey);
}

export function findMainTarget(run) {
    const targets = run?.quests?.targets || [];
    return targets.find((target) => target.kind === QUEST_TARGET_KINDS.MAIN) || null;
}

export function findSideTarget(run) {
    const targets = run?.quests?.targets || [];
    return targets.find((target) => target.kind === QUEST_TARGET_KINDS.SIDE) || null;
}

function stepReady(target, step) {
    if (!step || step.done) return false;
    for (const key of step.requires || []) {
        const dependency = (target.steps || []).find((entry) => entry.key === key);
        if (!dependency || !dependency.done) return false;
    }
    return true;
}

function mainRewardSpec(run) {
    const depth = Math.max(1, Math.round(Number(run?.depth) || 1));
    const rng = run?.questRng || null;
    let material = null;
    if (rng) {
        material = rng.chance(0.6) ? rollRune(rng, depth) : rollGem(rng, depth);
    }
    return { gold: mainRewardGold(depth), material };
}

/* ------------------------------------------------------------------ */
/* S05 支线：模板生成、回填、接取/放弃/失效替换                        */
/* ------------------------------------------------------------------ */

function monsterSummary(options = {}) {
    const summary = options.monsterSummary || {};
    const byKey = summary.byKey || {};
    const byRank = summary.byRank || {};
    const spawned = Math.max(0, Math.round(Number(options.spawnedCount) || summary.total || 0));
    return {
        total: spawned,
        byKey: byKey && typeof byKey === 'object' ? byKey : {},
        byRank: byRank && typeof byRank === 'object' ? byRank : {},
        names: summary.names || {},
        eliteCount: Math.max(0, Math.round(Number(summary.eliteCount) || byRank.elite || 0)),
        championCount: Math.max(0, Math.round(Number(summary.championCount) || byRank.champion || 0)),
        // SID15：只从本层真实生成的高阶怪词缀中选择，保证目标可完成。
        affixes: summary.affixes && typeof summary.affixes === 'object' ? summary.affixes : {},
    };
}

function roomSummary(options = {}) {
    const summary = options.roomSummary || {};
    return {
        reachable: Math.max(0, Math.round(Number(summary.reachable) || 0)),
        reachableNonBoss: Math.max(0, Math.round(Number(summary.reachableNonBoss) || 0)),
        total: Math.max(0, Math.round(Number(summary.total) || 0)),
    };
}

function sidePlacementUid(run, templateId, slot, index) {
    const runId = run?.quests?.runId || run?.runId || 'run';
    return `${runId}:side:${templateId}:${slot}:${index}`;
}

function buildSideRewardSpec(run, template) {
    const depth = Math.max(1, Math.round(Number(run?.depth) || 1));
    const rng = run?.questRng || null;
    const reward = template.reward || {};
    const spec = {};
    if (reward.gold) spec.gold = sideRewardGold(depth);
    if (reward.material === 'rune' && rng) spec.material = rollRune(rng, depth);
    if (reward.material === 'gem' && rng) spec.material = rollGem(rng, depth);
    // 危险目标可要求 2 枚同类材料；仍走现有堆叠入口，数量在提交时展开。
    spec.materialCount = Math.max(1, Math.round(Number(reward.materialCount) || 1));
    if (reward.potion) spec.potion = { kind: reward.potion, count: Math.max(1, Number(reward.potionCount) || 1) };
    if (reward.item && rng) {
        spec.item = rollDropItem(rng, {
            ilvl: clamp(depth * 9, 1, 99),
            rarity: reward.item === 'rare' ? 'rare' : 'magic',
            tier: 'normal',
        });
    }
    return spec;
}

function buildSideSteps(run, template, slot, options = {}) {
    const monsters = monsterSummary(options);
    const rooms = roomSummary(options);
    const depth = Math.max(1, Math.round(Number(run?.depth) || 1));
    if (template.objective === 'kill_type') {
        let key = '';
        let count = 0;
        for (const [monsterKey, value] of Object.entries(monsters.byKey)) {
            const n = Math.max(0, Math.round(Number(value) || 0));
            if (n > count) { key = monsterKey; count = n; }
        }
        if (!key && monsters.total > 0) count = monsters.total;
        if (count < 1) return null;
        const required = clamp(Math.min(template.killCap || 8, count), 1, template.killCap || 8);
        const name = monsters.names[key] || key || '游荡怪物';
        return {
            steps: [{
                key: 'kill', group: 'kill', type: QUEST_FACT_TYPES.MONSTER_KILLED,
                monsterKey: key, label: `击杀 ${required} 只${name}`,
                required, progress: 0, done: false,
            }],
            placements: [],
        };
    }
    if (template.objective === 'kill_elite') {
        if (monsters.championCount >= 1) {
            return {
                steps: [{
                    key: 'champion', group: 'kill', type: QUEST_FACT_TYPES.MONSTER_KILLED,
                    rankIn: ['champion'], label: '击败 1 名强化怪',
                    required: 1, progress: 0, done: false,
                }],
                placements: [],
            };
        }
        if (monsters.eliteCount >= 2) {
            return {
                steps: [{
                    key: 'elite', group: 'kill', type: QUEST_FACT_TYPES.MONSTER_KILLED,
                    rankIn: ['elite'], label: '击败 2 名精英',
                    required: 2, progress: 0, done: false,
                }],
                placements: [],
            };
        }
        return null;
    }
    if (template.objective === 'visit_rooms') {
        const required = Math.max(
            QUEST_SIDE_LIMITS.exploreMinRooms,
            Math.ceil(Math.max(1, rooms.reachableNonBoss) * (template.ratio || 0.6)),
        );
        return {
            steps: [{
                key: 'explore', group: 'explore', type: QUEST_FACT_TYPES.ROOM_VISITED,
                label: `探索 ${required} 个房间`, required, progress: 0, done: false,
            }],
            placements: [],
        };
    }
    if (template.objective === 'pickup_quest_items') {
        const required = Math.max(1, Math.round(Number(template.count) || 3));
        return {
            steps: [{
                key: 'collect', group: 'collect', type: QUEST_FACT_TYPES.ITEM_PICKED,
                questSource: template.questSource || template.id,
                label: `拾取 ${required} 枚回响碎片`, required, progress: 0, done: false,
            }],
            placements: [],
        };
    }
    if (template.objective === 'main_without_death') {
        return {
            steps: [{
                key: 'unbroken', group: 'survive', type: 'main.completed',
                label: '不死亡并完成本层主线', required: 1, progress: 0, done: false,
            }],
            placements: [],
        };
    }
    /* ---------------- S07.1 危险/高阶支线 ---------------- */
    if (template.objective === 'pickup_runes') {
        const required = Math.max(1, Math.round(Number(template.count) || 2));
        return {
            steps: [{
                key: 'runes', group: 'collect', type: QUEST_FACT_TYPES.ITEM_PICKED,
                itemKind: 'rune', label: `拾取 ${required} 枚符文`,
                required, progress: 0, done: false,
            }],
            placements: [],
        };
    }
    if (template.objective === 'cursed_chest') {
        const placement = {
            uid: sidePlacementUid(run, template.id, slot, 0),
            kind: template.objectKind || 'cursed_chest',
            stepKey: template.stepKey || 'side-cursed-chest',
            index: 0,
        };
        const waveCount = Math.max(1, Math.round(Number(template.wave?.elite) || 1)
            + Math.max(0, Math.round(Number(template.wave?.normal) || 4)));
        return {
            steps: [
                {
                    key: 'chest', group: 'interact', type: QUEST_FACT_TYPES.INTERACT_COMMITTED,
                    targetUids: [placement.uid], stepKey: placement.stepKey,
                    label: '打开诅咒宝箱', required: 1, progress: 0, done: false,
                },
                {
                    key: 'wave', group: 'kill', type: QUEST_FACT_TYPES.MONSTER_KILLED,
                    questSource: template.questSource || template.id,
                    label: `击败宝箱守卫 ${waveCount} 只`,
                    requires: ['chest'], required: waveCount, progress: 0, done: false,
                },
            ],
            placements: [placement],
        };
    }
    if (template.objective === 'timed_kill') {
        const cap = Math.max(1, Math.round(Number(template.killCap) || 10));
        const available = Math.max(0, Math.round(Number(monsters.total) || 0));
        if (available < 1) return null;
        const required = clamp(Math.min(cap, available), 1, cap);
        return {
            steps: [{
                key: 'timed', group: 'kill', type: QUEST_FACT_TYPES.MONSTER_KILLED,
                label: `限时击杀 ${required} 只怪物`,
                required, progress: 0, done: false,
            }],
            placements: [],
        };
    }
    if (template.objective === 'kill_boss_timed') {
        return {
            steps: [{
                key: 'boss', group: 'kill', type: QUEST_FACT_TYPES.BOSS_KILLED,
                label: '在限时内击败本层守门者',
                required: 1, progress: 0, done: false,
            }],
            placements: [],
        };
    }
    if (template.objective === 'kill_affix_elite') {
        const entries = Object.entries(monsters.affixes || {})
            .filter(([, value]) => value && Number(value.count) > 0)
            .sort((a, b) => (Number(b[1].count) || 0) - (Number(a[1].count) || 0));
        if (!entries.length) return null;
        const [affixKey, value] = entries[0];
        return {
            steps: [{
                key: 'affix', group: 'kill', type: QUEST_FACT_TYPES.MONSTER_KILLED,
                rankIn: ['elite', 'champion'], eliteMod: affixKey,
                label: `击杀 1 名带「${value.name || affixKey}」的精英`,
                required: 1, progress: 0, done: false,
            }],
            placements: [],
        };
    }
    const count = Math.max(1, Math.round(Number(template.count) || 1));
    const placements = [];
    for (let i = 0; i < count; i++) {
        placements.push({
            uid: sidePlacementUid(run, template.id, slot, i),
            kind: template.objectKind,
            stepKey: template.stepKey,
            index: i,
        });
    }
    const label = template.objective === 'interact_braziers' ? '点亮支线火盆'
        : template.objective === 'interact_altar' ? '激活失落祭坛'
            : template.objective === 'interact_totems' ? '摧毁腐化图腾'
                : template.objective === 'destroy_altars_before_summons' ? '摧毁仪式祭坛'
                    : template.objective === 'interact_caravan' ? '找回商队货物'
                        : '打开隐藏货箱';
    return {
        steps: [{
            key: template.id.toLowerCase(), group: 'interact', type: QUEST_FACT_TYPES.INTERACT_COMMITTED,
            targetUids: placements.map((entry) => entry.uid),
            stepKey: template.stepKey,
            label, required: count, progress: 0, done: false,
        }],
        placements,
    };
}

function buildSideTarget(run, template, slot, options = {}) {
    const profile = options.profile || null;
    const depth = Math.max(1, Math.round(Number(run?.depth) || 1));
    const built = buildSideSteps(run, template, slot, options);
    if (!built) return null;
    const receiptKey = sideReceiptKey(depth, template.template);
    const settled = options.ignoreReceipt !== true && receiptSettled(profile, receiptKey);
    const state = settled ? QUEST_SIDE_STATES.COMPLETED : QUEST_SIDE_STATES.OFFERED;
    const target = {
        uid: `${run?.quests?.runId || run?.runId || 'run'}:side:${template.id}:${slot}`,
        kind: QUEST_TARGET_KINDS.SIDE,
        slot,
        template: template.template,
        templateId: template.id,
        title: template.title,
        subtitle: template.subtitle,
        family: template.family,
        lightweight: template.lightweight === true,
        backfill: template.backfill !== false,
        dangerous: template.dangerous === true,
        dangerText: asText(template.dangerText, 120),
        timeLimitMs: Math.max(0, Math.round(Number(template.timeLimitMs) || 0)),
        startOn: template.startOn === 'boss_engage' ? 'boss_engage' : 'accept',
        failOn: template.failOn || '',
        summonLimit: Math.max(1, Math.round(Number(template.summonLimit) || 2)),
        timerStartedAt: 0,
        deadlineAt: 0,
        failureReason: '',
        waveSpawned: false,
        state,
        active: false,
        autoAccepted: false,
        steps: built.steps,
        placements: built.placements,
        receiptKey,
        rewardSpec: settled ? {} : buildSideRewardSpec(run, template),
        rewardState: settled ? 'already_granted' : 'pending',
        rewardApplied: null,
        acceptedAt: 0,
        createdAt: 0,
        completedAt: 0,
        missingSince: null,
        replacedOnce: false,
        effectsApplied: false,
    };
    if (settled) {
        for (const step of target.steps) {
            step.progress = step.required;
            step.done = true;
        }
    }
    return target;
}

function sideHistoryKey(depth, templateId) {
    return `d${Math.max(1, Math.round(Number(depth) || 1))}:${templateId}`;
}

/** 最近 3 层出现过的模板降权；不删除候选，保证仍有可选目标。 */
function sideWeight(profile, depth, template) {
    const history = Array.isArray(profile?.quest?.history) ? profile.quest.history : [];
    for (let offset = 1; offset <= QUEST_SIDE_LIMITS.historyDepth; offset++) {
        if (history.includes(sideHistoryKey(depth - offset, template.id))) {
            return QUEST_SIDE_LIMITS.historyWeight;
        }
    }
    return 1;
}

function rememberSideHistory(profile, depth, template) {
    const quest = profile?.quest;
    if (!quest || !Array.isArray(quest.history)) return;
    const key = sideHistoryKey(depth, template.id);
    quest.history = quest.history.filter((entry) => entry !== key);
    quest.history.push(key);
    if (quest.history.length > QUEST_LIMITS.historyLimit) {
        quest.history = quest.history.slice(-QUEST_LIMITS.historyLimit);
    }
}

function chooseSideTemplate(candidates, run, profile, depth, options = {}) {
    const pool = candidates.slice();
    const tries = Math.max(1, QUEST_SIDE_LIMITS.fallbackRerolls);
    for (let attempt = 0; attempt < tries && pool.length; attempt++) {
        let pick = null;
        if (run?.questRng && typeof run.questRng.weighted === 'function') {
            pick = run.questRng.weighted(pool, (entry) => sideWeight(profile, depth, entry));
        } else {
            pick = pool[Math.floor(Math.random() * pool.length)];
        }
        if (!pick) return null;
        const target = buildSideTarget(run, pick, options.slot || 0, options);
        if (target) return { template: pick, target };
        pool.splice(pool.indexOf(pick), 1);
    }
    return null;
}

function normalizeExplicitTemplates(raw) {
    const out = [];
    for (const entry of Array.isArray(raw) ? raw : []) {
        const template = sideTemplateById(entry) || sideTemplateByKey(entry);
        if (template && !out.includes(template)) out.push(template);
    }
    return out;
}

/**
 * 生成每层最多两个支线：首个轻量自动接取；同一层不重复模板；
 * 最近 3 层降权；依赖实际怪物/房间/精英数量校验，宁缺毋滥。
 */
export function generateSideQuests(run, options = {}) {
    const state = run?.quests;
    if (!state || state.ended || state.mode !== QUEST_MODE.FULL) return [];
    const profile = options.profile || null;
    const depth = Math.max(1, Math.round(Number(run.depth) || 1));
    const explicit = normalizeExplicitTemplates(options.sideTemplates);
    const candidates = explicit.length ? explicit : availableSideTemplates(depth);
    const settledTemplates = new Set();
    if (!explicit.length && profile?.quest) {
        for (const template of candidates) {
            if (receiptSettled(profile, sideReceiptKey(depth, template.template))) {
                settledTemplates.add(template.id);
            }
        }
    }
    const offered = candidates.filter((template) => !settledTemplates.has(template.id));
    const basePool = offered.filter((template) => template.dangerous !== true);
    const dangerPool = offered.filter((template) => template.dangerous === true);
    const sides = [];
    const used = new Set();
    const maxBase = explicit.length
        ? Math.min(QUEST_SIDE_LIMITS.offerCount, basePool.length)
        : QUEST_SIDE_LIMITS.offerCount;
    while (sides.length < maxBase) {
        const remaining = basePool.filter((template) => !used.has(template.id));
        if (!remaining.length) break;
        const wantLight = sides.length === 0
            && remaining.some((template) => template.lightweight === true);
        const pool = wantLight ? remaining.filter((template) => template.lightweight === true) : remaining;
        const picked = chooseSideTemplate(pool, run, profile, depth, {
            ...options,
            slot: sides.length,
            ignoreReceipt: options.ignoreReceipt === true,
        });
        if (picked) {
            used.add(picked.template.id);
            rememberSideHistory(profile, depth, picked.template);
            sides.push(picked.target);
            continue;
        }
        // 回退链：可验证的通用击杀 → 探索 → 不下发；回退只进基础槽，不伪装危险目标。
        const fallback = remaining.find((template) => template.id === 'SID01')
            || remaining.find((template) => template.id === 'SID07');
        if (!fallback) break;
        const target = buildSideTarget(run, fallback, sides.length, {
            ...options, ignoreReceipt: options.ignoreReceipt === true,
        });
        if (!target) break;
        used.add(fallback.id);
        rememberSideHistory(profile, depth, fallback);
        sides.push(target);
    }
    // 第 4 层起第三项危险目标：基础两项之后按概率加入；危险永不自动接取。
    const dangerAllowed = explicit.length
        ? dangerPool.length > 0
        : (depth >= QUEST_SIDE_LIMITS.dangerMinDepth && dangerPool.length > 0);
    const wantDanger = dangerAllowed && (explicit.length
        ? true
        : (typeof run.questRng?.chance === 'function' && run.questRng.chance(QUEST_SIDE_LIMITS.dangerousChance)));
    if (wantDanger) {
        const remaining = dangerPool.filter((template) => !used.has(template.id));
        const picked = chooseSideTemplate(remaining, run, profile, depth, {
            ...options,
            slot: sides.length,
            ignoreReceipt: options.ignoreReceipt === true,
        });
        if (picked) {
            used.add(picked.template.id);
            rememberSideHistory(profile, depth, picked.template);
            sides.push(picked.target);
        }
    }
    state.sideSlots = sides.map((target) => target.uid);
    if (sides.length) {
        state.targets.push(...sides);
        let autoDone = false;
        for (const target of sides) {
            if (target.state !== QUEST_SIDE_STATES.OFFERED) continue;
            if (!autoDone && target.lightweight && target.dangerous !== true) {
                target.state = QUEST_SIDE_STATES.ACCEPTED;
                target.active = true;
                target.autoAccepted = true;
                autoDone = true;
                state.sideAccepted = countAcceptedSides(run);
                startSideTimer(run, target, state.stats);
                applyBackfill(run, target, state.stats, options.host || null);
            }
        }
        state.sideAccepted = countAcceptedSides(run);
        state.sideQuestUid = sides.find((target) => target.state === QUEST_SIDE_STATES.ACCEPTED)?.uid
            || sides[0]?.uid || '';
    }
    syncQuestObjects(run);
    return sides;
}

function countAcceptedSides(run) {
    return (run?.quests?.targets || []).filter((target) => (
        target.kind === QUEST_TARGET_KINDS.SIDE && target.state === QUEST_SIDE_STATES.ACCEPTED
    )).length;
}

/** 危险目标计时只读 run.clockMs；暂停/营地/加载冻结时不会到期。 */
function startSideTimer(run, target, stats) {
    if (!target || !(target.timeLimitMs > 0) || target.deadlineAt > 0) return false;
    const now = Math.max(0, Math.round(Number(run?.clockMs) || 0));
    let startAt = now;
    if (target.startOn === 'boss_engage') {
        if (stats?.bossEngagedAt == null) return false;
        startAt = Math.max(0, Math.round(Number(stats.bossEngagedAt) || 0));
    }
    target.timerStartedAt = startAt;
    target.deadlineAt = startAt + Math.max(1000, Math.round(target.timeLimitMs));
    return true;
}

function failSideQuest(run, target, reason) {
    const state = run?.quests;
    if (!state || !target || target.state !== QUEST_SIDE_STATES.ACCEPTED) return false;
    target.state = QUEST_SIDE_STATES.FAILED;
    target.active = false;
    target.failureReason = reason || 'failed';
    state.counters.dangerFailed = (state.counters.dangerFailed || 0) + 1;
    state.sideAccepted = countAcceptedSides(run);
    state.lastSideAction = {
        action: 'fail',
        uid: target.uid,
        templateId: target.templateId,
        reason: target.failureReason,
    };
    syncQuestObjects(run);
    return true;
}

/**
 * 轻量/标准支线接取时用本层已发生事实回填；危险/限时不属于 S05。
 * 回填只读事实汇总，不重放奖励，也不重复推进已完成步骤。
 */
export function applyBackfill(run, target, stats, host = null) {
    if (!target || target.backfill === false || !stats) return false;
    let advanced = false;
    for (const step of target.steps || []) {
        if (step.done) continue;
        let count = 0;
        if (step.type === QUEST_FACT_TYPES.MONSTER_KILLED) {
            if (step.eliteMod) count = stats.kills?.byMod?.[step.eliteMod] || 0;
            else if (step.monsterKey) count = stats.kills?.byKey?.[step.monsterKey] || 0;
            else if (Array.isArray(step.rankIn)) {
                count = step.rankIn.reduce((sum, rank) => sum + (stats.kills?.byRank?.[rank] || 0), 0);
            } else count = stats.kills?.total || 0;
        } else if (step.type === QUEST_FACT_TYPES.ITEM_PICKED && step.itemKind) {
            count = step.itemKind === 'rune' ? (stats.runesPicked || 0) : 0;
        } else if (step.type === QUEST_FACT_TYPES.ITEM_PICKED && step.questSource) {
            count = stats.questPicked?.[step.questSource] || 0;
        } else if (step.type === QUEST_FACT_TYPES.ROOM_VISITED) {
            count = Math.max(0, Math.round(Number(stats.roomsNonBoss) || 0));
        } else if (step.type === QUEST_FACT_TYPES.INTERACT_COMMITTED && Array.isArray(step.targetUids)) {
            count = step.targetUids.filter((uid) => (
                (run.interactables || []).some((entry) => entry.uid === uid && entry.state === 'done')
            )).length;
        }
        if (count <= 0) continue;
        const next = Math.min(step.required, count);
        if (next > step.progress) {
            step.progress = next;
            advanced = true;
        }
        if (step.progress >= step.required) step.done = true;
    }
    if (advanced) {
        syncQuestObjects(run);
        maybeCompleteSide(run, target, host);
    }
    return advanced;
}

/** 主线完成且未死亡时，SID08 不灭之火在接取或完成时结算。 */
function maybeCompleteSide(run, target, host = null) {
    if (!target || target.state !== QUEST_SIDE_STATES.ACCEPTED) return false;
    if (!(target.steps || []).every((step) => step.done)) return false;
    return completeSideQuest(run, target, host?.profile || null, host);
}

export function completeSideQuest(run, target, profile, host = null) {
    if (!target || target.state !== QUEST_SIDE_STATES.ACCEPTED) return false;
    target.state = QUEST_SIDE_STATES.COMPLETED;
    target.active = false;
    target.deadlineAt = 0;
    target.failureReason = '';
    target.completedAt = Math.round(Number(run?.clockMs) || 0);
    const state = run?.quests;
    if (state) {
        state.counters.targetsCompleted++;
        state.sideAccepted = countAcceptedSides(run);
    }
    const reward = commitTargetReward(run, target, profile, host);
    if (reward.granted && state) state.counters.rewardsGranted++;
    target.rewardOutcome = reward;
    if (!target.effectsApplied && typeof host?.applySideCompletion === 'function') {
        host.applySideCompletion(run, target, profile, reward);
        target.effectsApplied = true;
    }
    syncQuestObjects(run);
    return true;
}

export function acceptSideQuest(run, uid, profile = null, host = null) {
    const state = run?.quests;
    if (!state || state.ended) return { ok: false, reason: 'no_run' };
    const target = (state.targets || []).find((entry) => entry.uid === uid
        && entry.kind === QUEST_TARGET_KINDS.SIDE);
    if (!target) return { ok: false, reason: 'not_found', uid };
    if (target.state === QUEST_SIDE_STATES.ACCEPTED || target.state === QUEST_SIDE_STATES.COMPLETED) {
        return { ok: false, reason: 'already_accepted', uid };
    }
    if (![QUEST_SIDE_STATES.OFFERED, QUEST_SIDE_STATES.ABANDONED, QUEST_SIDE_STATES.EXPIRED]
        .includes(target.state)) {
        return { ok: false, reason: 'not_offerable', uid, state: target.state };
    }
    if (countAcceptedSides(run) >= QUEST_SIDE_LIMITS.maxAccepted) {
        return { ok: false, reason: 'max_accepted', uid, max: QUEST_SIDE_LIMITS.maxAccepted };
    }
    target.state = QUEST_SIDE_STATES.ACCEPTED;
    target.active = true;
    target.acceptedAt = Math.round(Number(run.clockMs) || 0);
    startSideTimer(run, target, state.stats);
    state.sideAccepted = countAcceptedSides(run);
    state.sideQuestUid = target.uid;
    applyBackfill(run, target, state.stats, host);
    syncQuestObjects(run);
    if (typeof host?.onSideAccepted === 'function') host.onSideAccepted(run, target);
    // SID08：接取时主线已完成且本层未死亡，立即结算。
    if ((target.steps || []).some((step) => step.type === 'main.completed')) {
        const main = findMainTarget(run);
        if (main && main.state === QUEST_TARGET_STATES.COMPLETED
            && (state.stats?.deaths || 0) === 0) {
            const step = target.steps.find((entry) => entry.type === 'main.completed');
            if (step) { step.progress = step.required; step.done = true; }
            completeSideQuest(run, target, profile, host);
        }
    }
    state.lastSideAction = { action: 'accept', uid, templateId: target.templateId, at: target.acceptedAt };
    return {
        ok: true,
        reason: '',
        uid,
        templateId: target.templateId,
        state: target.state,
        accepted: state.sideAccepted,
        progress: target.steps[0]?.progress || 0,
        required: target.steps[0]?.required || 0,
    };
}

export function abandonSideQuest(run, uid) {
    const state = run?.quests;
    if (!state || state.ended) return { ok: false, reason: 'no_run' };
    const target = (state.targets || []).find((entry) => entry.uid === uid
        && entry.kind === QUEST_TARGET_KINDS.SIDE);
    if (!target) return { ok: false, reason: 'not_found', uid };
    if (target.state !== QUEST_SIDE_STATES.ACCEPTED) {
        return { ok: false, reason: 'not_accepted', uid, state: target.state };
    }
    target.state = QUEST_SIDE_STATES.ABANDONED;
    target.active = false;
    target.timerStartedAt = 0;
    target.deadlineAt = 0;
    target.failureReason = '';
    state.sideAccepted = countAcceptedSides(run);
    state.lastSideAction = { action: 'abandon', uid, templateId: target.templateId };
    syncQuestObjects(run);
    return { ok: true, reason: '', uid, state: target.state, accepted: state.sideAccepted };
}

function replaceSideTarget(run, target, options = {}) {
    const state = run?.quests;
    if (!state) return null;
    // 回退链：可验证的通用击杀 → 房间探索 → 不下发；所有回退仍按真实生成校验。
    const fallbackPool = ['SID01', 'SID07']
        .map((id) => sideTemplateById(id))
        .filter(Boolean);
    let replacement = null;
    let fallback = null;
    for (const template of fallbackPool) {
        const candidate = buildSideTarget(run, template, target.slot || 0, {
            ...options,
            ignoreReceipt: true,
        });
        if (candidate) {
            replacement = candidate;
            fallback = template;
            break;
        }
    }
    if (!replacement) {
        target.state = QUEST_SIDE_STATES.EXPIRED;
        state.sideExpired = (state.sideExpired || 0) + 1;
        return null;
    }
    replacement.uid = target.uid;
    replacement.slot = target.slot;
    replacement.replacedOnce = true;
    replacement.state = QUEST_SIDE_STATES.ACCEPTED;
    replacement.active = true;
    replacement.autoAccepted = false;
    replacement.replacementFor = target.templateId;
    replacement.acceptedAt = Math.round(Number(run.clockMs) || 0);
    target.state = QUEST_SIDE_STATES.REPLACED;
    target.active = false;
    const index = state.targets.indexOf(target);
    if (index >= 0) state.targets[index] = replacement;
    state.sideExpired = (state.sideExpired || 0) + 1;
    state.sideAccepted = countAcceptedSides(run);
    applyBackfill(run, replacement, state.stats, options.host || null);
    syncQuestObjects(run);
    if (typeof options.host?.onSideAccepted === 'function') options.host.onSideAccepted(run, replacement);
    return replacement;
}

/**
 * 失效检测：对象/碎片在接取后消失超过 10 秒（runClockMs）则免费替换一次。
 * 只在可战斗更新中调用；暂停/营地/加载冻结。
 */
export function tickSideQuests(run, host = null) {
    const state = run?.quests;
    if (!state || state.ended || state.mode !== QUEST_MODE.FULL) return [];
    const now = Math.max(0, Math.round(Number(run.clockMs) || 0));
    const actions = [];
    const main = findMainTarget(run);
    for (const target of state.targets.slice()) {
        if (!target || target.kind !== QUEST_TARGET_KINDS.SIDE) continue;
        if (target.state === QUEST_SIDE_STATES.ACCEPTED) {
            const allStepsDone = (target.steps || []).length > 0
                && (target.steps || []).every((step) => step.done);
            if (allStepsDone) continue;
            // S07.1：限时危险目标随 run.clockMs 计时；Boss 交战后才开始的由事件补启。
            if (target.timeLimitMs > 0 && !(target.deadlineAt > 0)) {
                startSideTimer(run, target, state.stats);
            }
            if (target.deadlineAt > 0 && now >= target.deadlineAt) {
                if (failSideQuest(run, target, 'timeout')) {
                    actions.push({ uid: target.uid, action: 'failed', reason: 'timeout', templateId: target.templateId });
                }
                continue;
            }
            if (target.failOn === 'boss_summons'
                && (state.stats?.bossSummons || 0) >= (target.summonLimit || 2)) {
                if (failSideQuest(run, target, 'boss_summons')) {
                    actions.push({ uid: target.uid, action: 'failed', reason: 'boss_summons', templateId: target.templateId });
                }
                continue;
            }
            // SID08：不灭之火在主完成时结算；死亡事实已使整层支线失效。
            if ((target.steps || []).some((step) => step.type === 'main.completed')) {
                if ((state.stats?.deaths || 0) > 0) {
                    target.state = QUEST_SIDE_STATES.FAILED;
                    target.active = false;
                    state.sideAccepted = countAcceptedSides(run);
                    actions.push({ uid: target.uid, action: 'failed', reason: 'death' });
                    continue;
                }
                if (main?.state === QUEST_TARGET_STATES.COMPLETED) {
                    const step = target.steps.find((entry) => entry.type === 'main.completed');
                    if (step) { step.progress = step.required; step.done = true; }
                    if (completeSideQuest(run, target, host?.profile || null, host)) {
                        actions.push({ uid: target.uid, action: 'completed', templateId: target.templateId });
                    }
                }
                continue;
            }
            // 对象类：绑定的交互对象不存在视为依赖异常。
            const missing = (target.steps || []).some((step) => (
                Array.isArray(step.targetUids)
                && !step.done
                && step.targetUids.some((uid) => !(run.interactables || []).some((entry) => entry.uid === uid))
            ));
            if (missing) {
                if (target.missingSince == null) target.missingSince = now;
                if (now - target.missingSince >= QUEST_SIDE_LIMITS.expireMs) {
                    const replacement = replaceSideTarget(run, target, { profile: host?.profile || null, host });
                    actions.push({
                        uid: target.uid,
                        action: replacement ? 'replaced' : 'expired',
                        templateId: replacement?.templateId || target.templateId,
                    });
                }
            } else {
                target.missingSince = null;
            }
        }
    }
    return actions;
}

/**
 * 生成第 1～9 层正式主线与每层两个支线。主线对象由 world 先放置，这里只绑定
 * 稳定的 targetUid；教学未结束时主线 `active=false`，HUD 不抢教学焦点。
 * 返回 {main, sides, side}，失败返回 null（不会留下半生成状态）。
 */
export function beginFloorQuest(run, options = {}) {
    const state = run?.quests;
    if (!state || state.ended || state.mode !== QUEST_MODE.FULL || !isCoveredDepth(run.depth)) return null;
    const profile = options.profile || null;
    const depth = Math.max(1, Math.round(Number(run.depth) || 1));
    const chapter = chapterForDepth(depth);
    const ritual = ritualForDepth(depth);
    // 旧调用兼容：brazierUids 仅用于第 1～2 层且数量不足时视为仪式对象。
    const ritualUids = (Array.isArray(options.ritualUids) ? options.ritualUids
        : (Array.isArray(options.brazierUids) ? options.brazierUids : []))
        .map((uid) => asText(uid, 160)).filter(Boolean);
    const fragmentUid = asText(options.fragmentUid, 160);
    const expectedCount = ritual?.count || 2;
    if (!fragmentUid || ritualUids.length < expectedCount) return null;

    const tutorialActive = options.tutorialActive === true;
    const mainUid = `${state.runId || run.runId || 'run'}:main:d${depth}`;
    const receiptKey = mainReceiptKey(depth);
    const already = receiptSettled(profile, receiptKey);
    const ritualStepKey = ritual?.stepKey || QUEST_MAIN_D1.brazierStepKey;
    const steps = ritualUids.slice(0, expectedCount).map((uid, index) => ({
        key: `ritual-${index}`,
        group: 'ritual',
        type: QUEST_FACT_TYPES.INTERACT_COMMITTED,
        targetUid: uid,
        stepKey: ritualStepKey,
        label: ritual?.label || QUEST_MAIN_D1.stepLabels.braziers,
        required: 1,
        progress: 0,
        done: false,
    }));
    steps.push({
        key: 'boss',
        group: 'boss',
        type: QUEST_FACT_TYPES.BOSS_KILLED,
        label: '击败守门者',
        required: 1,
        progress: 0,
        done: false,
    });
    steps.push({
        key: 'final',
        group: 'final',
        type: QUEST_FACT_TYPES.INTERACT_COMMITTED,
        targetUid: fragmentUid,
        stepKey: QUEST_MAIN_D1.fragmentStepKey,
        label: isChapterEndDepth(depth) && chapter ? chapter.ritual.finalLabel
            : '取回本层回响残片',
        requires: [...steps.map((step) => step.key), 'boss'],
        required: 1,
        progress: 0,
        done: false,
    });
    const main = {
        uid: mainUid,
        kind: QUEST_TARGET_KINDS.MAIN,
        template: chapter ? `main_${chapter.ritual.kind}` : QUEST_MAIN_D1.template,
        title: ritual?.title || QUEST_MAIN_D1.title,
        subtitle: ritual?.subtitle || QUEST_MAIN_D1.subtitle,
        chapterId: chapter?.id || 0,
        chapterName: chapter?.name || '',
        sealKey: chapter?.sealKey || '',
        sealName: chapter?.sealName || '',
        state: QUEST_TARGET_STATES.ACCEPTED,
        active: !tutorialActive,
        steps,
        stepLabels: {
            ritual: ritual?.label || QUEST_MAIN_D1.stepLabels.braziers,
            boss: '击败守门者',
            final: isChapterEndDepth(depth) && chapter ? chapter.ritual.finalLabel : '取回本层回响残片',
        },
        receiptKey,
        rewardSpec: mainRewardSpec(run),
        rewardState: already ? 'already_granted' : 'pending',
        rewardApplied: null,
        createdAt: 0,
        completedAt: 0,
    };
    state.targets.push(main);
    state.mainQuestUid = main.uid;
    state.mainActive = main.active;

    // 章末烬印：奖励只在首次通关提交；第三/终章延迟到 S07.3 的结算/二选一。
    if (chapter && isChapterEndDepth(depth) && !chapterRewardDeferred(chapter)) {
        const chapterKey = chapterReceiptKey(chapter.id);
        const chapterSettled = receiptSettled(profile, chapterKey);
        state.chapterReward = {
            chapterId: chapter.id,
            chapterName: chapter.name,
            receiptKey: chapterKey,
            sealKey: chapter.sealKey,
            sealName: chapter.sealName,
            settled: chapterSettled,
            rewardSpec: chapterSettled ? null : buildChapterRewardSpec(run, chapter),
        };
    } else {
        state.chapterReward = null;
    }

    const sides = generateSideQuests(run, {
        ...options,
        profile,
        host: options.host || null,
    });
    syncQuestObjects(run);
    const side = sides.find((target) => target.state === QUEST_SIDE_STATES.ACCEPTED) || sides[0] || null;
    return { main, sides, side };
}

function buildChapterRewardSpec(run, chapter) {
    const depth = Math.max(1, Math.round(Number(run?.depth) || 1));
    const rng = run?.questRng || null;
    const spec = {};
    if (rng) {
        spec.item = rollDropItem(rng, {
            ilvl: clamp(depth * 9 + 3, 1, 99),
            rarity: chapter.chapterReward?.itemRarity === 'rare' ? 'rare' : 'magic',
            tier: 'boss',
        });
        spec.material = chapter.chapterReward?.material === 'gem'
            ? rollGem(rng, depth + 3)
            : rollRune(rng, depth + 3);
    }
    return spec;
}

/** 章末奖励与烬印的唯一提交入口；与主线同一次保存。 */
export function commitChapterReward(run, profile, host = null) {
    const state = run?.quests;
    const chapterReward = state?.chapterReward;
    if (!state || !chapterReward || !profile?.quest) {
        return { granted: false, reason: 'no_chapter', receiptKey: '' };
    }
    const quest = profile.quest;
    const receiptKey = chapterReward.receiptKey;
    if (quest.receipts.includes(receiptKey)) {
        // 幂等恢复：凭据已存在时补齐章节/烬印标记，不再发第二份奖励。
        if (chapterReward.sealKey && QUEST_FRAGMENT_KEYS.includes(chapterReward.sealKey)) {
            quest.fragments[chapterReward.sealKey] = true;
        }
        quest.chapters[String(chapterReward.chapterId)] = {
            cleared: true,
            rewardClaimed: true,
            echoTaken: true,
        };
        return { granted: false, reason: 'receipt_exists', receiptKey, pendingCount: 0 };
    }
    if (!chapterReward.rewardSpec) {
        return { granted: false, reason: 'no_reward_spec', receiptKey, pendingCount: 0 };
    }
    const target = {
        uid: `${state.runId || 'run'}:chapter:${chapterReward.chapterId}`,
        kind: 'chapter',
        receiptKey,
        rewardSpec: chapterReward.rewardSpec,
        rewardState: 'pending',
    };
    const reward = commitTargetReward(run, target, profile, host, { deferSave: true });
    if (reward.granted || reward.reason === 'receipt_exists') {
        chapterReward.settled = true;
        if (chapterReward.sealKey && QUEST_FRAGMENT_KEYS.includes(chapterReward.sealKey)) {
            quest.fragments[chapterReward.sealKey] = true;
        }
        quest.chapters[String(chapterReward.chapterId)] = {
            cleared: true,
            rewardClaimed: reward.granted === true || !!quest.chapters[String(chapterReward.chapterId)]?.rewardClaimed,
            echoTaken: true,
        };
    }
    return { ...reward, chapterId: chapterReward.chapterId, sealKey: chapterReward.sealKey };
}

function chapterItemLabel(item) {
    if (!item) return '装备';
    const rarity = item.rarity === 'set' ? '套装'
        : item.rarity === 'unique' ? '暗金'
            : item.rarity === 'rare' ? '稀有' : '装备';
    return `${rarity}：${item.name}`;
}

/** 第三章奖励：用本层 questRng 一次确定套装/暗金两个真实选项。 */
function buildChapterChoiceOptions(run, chapter) {
    const rng = run?.questRng || null;
    if (!rng) return [];
    const depth = Math.max(1, Math.round(Number(run?.depth) || 1));
    const rarities = Array.isArray(chapter?.chapterReward?.itemRarities)
        ? chapter.chapterReward.itemRarities : ['set', 'unique'];
    const options = [];
    for (const rarity of rarities) {
        const item = rollDropItem(rng, {
            ilvl: clamp(depth * 9 + 5, 1, 99),
            rarity,
            tier: 'boss',
        });
        if (!item) continue;
        options.push({
            id: rarity === 'set' ? 'set' : rarity === 'unique' ? 'unique' : `option${options.length + 1}`,
            kind: 'item',
            label: chapterItemLabel(item),
            item,
        });
    }
    return options;
}

/**
 * S07.3 延迟章节奖励：第三章进入二选一 pending，终章自动结算保底装备、
 * 称号与无尽解锁。所有写入沿用 chapter:c{id} 幂等键，不碰三枚烬印。
 */
export function commitDeferredChapterReward(run, profile, host = null) {
    const state = run?.quests;
    const depth = Math.max(1, Math.round(Number(run?.depth) || 1));
    const chapter = chapterForDepth(depth);
    if (!state || !profile?.quest || !chapter || !isChapterEndDepth(depth)) {
        return { granted: false, reason: 'no_chapter', receiptKey: '' };
    }
    if (chapterRewardDeferred(chapter) !== true) {
        return { granted: false, reason: 'not_deferred', receiptKey: chapterReceiptKey(chapter.id) };
    }
    const quest = profile.quest;
    const receiptKey = chapterReceiptKey(chapter.id);
    if (quest.receipts.includes(receiptKey)) {
        if (chapter.id === 5) {
            if (!quest.titles.includes(QUEST_TITLE_FINALE)) quest.titles.push(QUEST_TITLE_FINALE);
            quest.endless = { unlocked: true };
        }
        quest.chapters[String(chapter.id)] = {
            ...(quest.chapters[String(chapter.id)] || {}),
            cleared: true,
            rewardClaimed: true,
            echoTaken: true,
        };
        return {
            granted: false, reason: 'receipt_exists', receiptKey,
            chapterId: chapter.id, pendingCount: quest.pending.length,
            endlessUnlocked: quest.endless?.unlocked === true,
        };
    }
    const existing = quest.pending.find((entry) => entry.sourceKey === receiptKey);
    if (existing) {
        return {
            granted: false, reason: 'pending_exists', receiptKey,
            pendingId: existing.id, pendingCount: quest.pending.length, chapterId: chapter.id,
        };
    }
    if (chapter.chapterReward?.choice === true) {
        const options = buildChapterChoiceOptions(run, chapter);
        if (!options.length) {
            return { granted: false, reason: 'no_reward_spec', receiptKey, chapterId: chapter.id, pendingCount: 0 };
        }
        const pending = pushPending(quest, {
            id: pendingEntryId(receiptKey, QUEST_PENDING_KINDS.CHOICE),
            kind: QUEST_PENDING_KINDS.CHOICE,
            options,
            sourceKey: receiptKey,
            depth,
            createdAt: Date.now(),
        });
        if (!pending) {
            return { granted: false, reason: 'pending_limit', receiptKey, chapterId: chapter.id, pendingCount: quest.pending.length };
        }
        quest.chapters[String(chapter.id)] = {
            ...(quest.chapters[String(chapter.id)] || {}),
            cleared: true,
            rewardClaimed: false,
            echoTaken: true,
        };
        return {
            granted: false, reason: 'choice_pending', receiptKey,
            pendingId: pending.id, pendingCount: 1, chapterId: chapter.id,
            options: options.map((option) => ({ id: option.id, label: option.label })),
        };
    }
    const item = rollDropItem(run.questRng, {
        ilvl: clamp(depth * 9 + 5, 1, 99),
        rarity: chapter.chapterReward?.itemRarity === 'unique' ? 'unique' : 'rare',
        tier: 'boss',
    });
    const target = {
        uid: `${state.runId || 'run'}:chapter:${chapter.id}`,
        kind: 'chapter',
        receiptKey,
        rewardSpec: { item },
        rewardState: 'pending',
    };
    const reward = commitTargetReward(run, target, profile, host, { deferSave: true });
    if (reward.granted || reward.reason === 'receipt_exists') {
        if (!quest.titles.includes(QUEST_TITLE_FINALE)) quest.titles.push(QUEST_TITLE_FINALE);
        if (chapter.chapterReward?.endlessUnlock === true) quest.endless = { unlocked: true };
        quest.chapters[String(chapter.id)] = {
            ...(quest.chapters[String(chapter.id)] || {}),
            cleared: true,
            rewardClaimed: true,
            echoTaken: true,
        };
    }
    return {
        ...reward,
        chapterId: chapter.id,
        receiptKey,
        title: QUEST_TITLE_FINALE,
        endlessUnlocked: quest.endless?.unlocked === true,
        itemName: item?.name || '',
        itemRarity: item?.rarity || '',
        itemPending: (reward.applied?.pending || 0) > 0,
        pendingCount: reward.pendingCount || 0,
    };
}

/** 教学 done/skipped 后激活当前层主线；重复调用幂等，不重开层。 */
export function activateMainQuest(run) {
    const state = run?.quests;
    const main = findMainTarget(run);
    if (!state || state.ended || !main) return { ok: false, reason: 'no_main' };
    if (main.active && state.mainActive) return { ok: true, reason: 'already', uid: main.uid };
    main.active = true;
    state.mainActive = true;
    syncQuestObjects(run);
    return { ok: true, reason: '', uid: main.uid };
}

/**
 * 主/支线对象的可用性只由任务步骤派生，不复制第二份真值：
 * - 主线未激活：所有主线对象不可交互；
 * - 火盆按各自步骤；残片需两座火盆与 Boss 都完成；
 * - 已完成的交互对象保持 done，不再可选。
 */
export function syncQuestObjects(run) {
    const state = run?.quests;
    const main = findMainTarget(run);
    if (!state) return;
    if (main) {
        const byUid = new Map();
        for (const step of main.steps || []) {
            if (step.targetUid) byUid.set(step.targetUid, step);
        }
        for (const target of ensureInteractables(run)) {
            if (target.role !== QUEST_OBJECT_ROLES.MAIN || target.ownerQuestUid !== main.uid) continue;
            const step = byUid.get(target.uid);
            if (!step) {
                target.available = false;
                continue;
            }
            // 已交互的对象必须立刻不可用：多对象共享一个步骤时，步骤未完成也不能让它继续可选。
            if (step.done || target.state === 'done' || target.committed === true) {
                target.available = false;
                continue;
            }
            // 引导中保持当前可用性，避免 tick 误判取消；其它非 idle 状态不可复用。
            if (target.state !== 'idle') continue;
            target.available = state.mainActive === true && main.active === true
                && main.state === QUEST_TARGET_STATES.ACCEPTED && stepReady(main, step);
        }
    }
    // 支线对象：只有已接取且所在步骤可推进时可用；offered/abandoned 一律不可交互。
    for (const side of state.targets || []) {
        if (side.kind !== QUEST_TARGET_KINDS.SIDE) continue;
        const byUid = new Map();
        for (const step of side.steps || []) {
            for (const uid of step.targetUids || (step.targetUid ? [step.targetUid] : [])) {
                byUid.set(uid, step);
            }
        }
        if (!byUid.size) continue;
        const interactable = side.state === QUEST_SIDE_STATES.ACCEPTED && side.active !== false;
        for (const target of ensureInteractables(run)) {
            if (target.role !== QUEST_OBJECT_ROLES.SIDE || target.ownerQuestUid !== side.uid) continue;
            const step = byUid.get(target.uid);
            if (!step) {
                target.available = false;
                continue;
            }
            // 同一支线步骤可能包含多个火盆/图腾：已完成的那个必须失去可用性，
            // 否则会继续显示目标指引，但交互候选又因 state!=idle 被排除。
            if (step.done || target.state === 'done' || target.committed === true) {
                target.available = false;
                continue;
            }
            if (target.state !== 'idle') continue;
            target.available = interactable && stepReady(side, step);
        }
    }
}

/** 主线奖励：只经奖励账本提交一次，保存由 commitFloorClear 统一完成。 */
export function commitMainReward(run, profile, host = null) {
    const main = findMainTarget(run);
    if (!main) return { granted: false, reason: 'no_main', receiptKey: '' };
    return commitTargetReward(run, main, profile, host, { deferSave: true });
}

function sideSnapshot(target, run = null) {
    const steps = target?.steps || [];
    // 未完成时显示当前步骤；全部完成后显示最后一步，避免多步目标回到 1/1 的旧进度。
    const step = steps.find((entry) => !entry.done) || steps[steps.length - 1] || null;
    const now = Math.max(0, Math.round(Number(run?.clockMs) || 0));
    const deadlineAt = Math.max(0, Math.round(Number(target?.deadlineAt) || 0));
    const limitMs = Math.max(0, Math.round(Number(target?.timeLimitMs) || 0));
    const timerRunning = target?.state === QUEST_SIDE_STATES.ACCEPTED && deadlineAt > now;
    return {
        uid: target?.uid || '',
        template: target?.template || '',
        templateId: target?.templateId || '',
        title: target?.title || '',
        subtitle: target?.subtitle || '',
        family: target?.family || '',
        lightweight: target?.lightweight === true,
        autoAccepted: target?.autoAccepted === true,
        dangerous: target?.dangerous === true,
        dangerText: target?.dangerText || '',
        failureReason: target?.failureReason || '',
        state: target?.state || '',
        accepted: target?.state === QUEST_SIDE_STATES.ACCEPTED,
        offered: target?.state === QUEST_SIDE_STATES.OFFERED,
        abandoned: target?.state === QUEST_SIDE_STATES.ABANDONED,
        failed: target?.state === QUEST_SIDE_STATES.FAILED,
        rewardState: target?.rewardState || '',
        reward: ([QUEST_SIDE_STATES.COMPLETED, QUEST_SIDE_STATES.FAILED, QUEST_SIDE_STATES.EXPIRED].includes(target?.state)
            || target?.rewardState === 'already_granted')
            ? null : rewardPreview(target?.rewardSpec),
        backfill: target?.backfill !== false,
        progress: step?.progress || 0,
        required: step?.required || 0,
        done: !!step && steps.every((entry) => entry.done),
        stepLabel: step?.label || '',
        timer: limitMs ? {
            limitMs,
            started: deadlineAt > 0,
            running: timerRunning,
            remainingMs: deadlineAt > 0 ? Math.max(0, deadlineAt - now) : limitMs,
        } : null,
        slot: target?.slot ?? -1,
    };
}

/** 只读投影：目标 HUD/详情面板读取同一份任务状态。 */
export function floorQuestSnapshot(run, profile = null) {
    const state = run?.quests || null;
    const main = findMainTarget(run);
    const sideTargets = (state?.targets || []).filter((target) => target.kind === QUEST_TARGET_KINDS.SIDE);
    const sides = sideTargets.map((target) => sideSnapshot(target, run));
    const side = sides.find((entry) => entry.accepted) || sides[0] || null;
    const ritual = main ? (main.steps || []).filter((step) => step.group === 'ritual') : [];
    const bossStep = main ? (main.steps || []).find((step) => step.key === 'boss') : null;
    const finalStep = main ? (main.steps || []).find((step) => step.key === 'final') : null;
    const ritualDone = ritual.filter((step) => step.done).length;
    // 没有真实 run（菜单/营地/死亡后）时不把 depth=0 误解析成第 1 章。
    const chapter = run && run.depth ? chapterForDepth(run.depth) : null;
    const chapterReward = state?.chapterReward || null;
    const chapterKey = chapter ? chapterReceiptKey(chapter.id) : '';
    const chapterPending = chapterKey
        ? (profile?.quest?.pending || []).find((entry) => entry.sourceKey === chapterKey) || null
        : null;
    const chapterReceipt = !!(chapterKey && profile?.quest?.receipts?.includes(chapterKey));
    return {
        mode: state?.mode || 'none',
        depth: run?.depth || 0,
        mainActive: state?.mainActive === true,
        cleared: run?.cleared === true,
        exitActive: run?.exitActive === true,
        chapter: chapter ? {
            id: chapter.id,
            name: chapter.name,
            theme: chapter.theme,
            bossName: chapter.bossName,
            chapterEnd: chapter.chapterEndDepth === (run?.depth || 0),
            sealKey: chapter.sealKey,
            sealName: chapter.sealName,
            hasSeal: chapterHasSeal(chapter),
            rewardDeferred: chapterRewardDeferred(chapter),
            sealOwned: chapterHasSeal(chapter) && profile?.quest?.fragments?.[chapter.sealKey] === true,
            chapterClaimed: !!profile?.quest?.chapters?.[String(chapter.id)]?.rewardClaimed || chapterReceipt,
            chapterCleared: profile?.quest?.chapters?.[String(chapter.id)]?.cleared === true
                || !!profile?.quest?.firstClears?.includes(chapter.chapterEndDepth),
            chapterRewardState: chapterReward
                ? (chapterReward.settled ? 'already_granted' : 'pending')
                : chapterPending
                    ? (chapterPending.kind === QUEST_PENDING_KINDS.CHOICE ? 'choice_pending' : 'granted_pending')
                    : chapterReceipt
                        ? 'already_granted'
                        : (chapterRewardDeferred(chapter) ? 'deferred' : 'none'),
            reward: chapterReward && !chapterReward.settled
                ? rewardPreview(chapterReward.rewardSpec)
                : null,
        } : null,
        chapterTimeline: chapterTimeline(profile, run?.depth || 0),
        sealSlots: sealSlots(profile),
        seals: {
            memory: profile?.quest?.fragments?.memory === true,
            life: profile?.quest?.fragments?.life === true,
            price: profile?.quest?.fragments?.price === true,
        },
        main: main ? {
            uid: main.uid,
            title: main.title,
            subtitle: main.subtitle,
            state: main.state,
            rewardState: main.rewardState,
            reward: main.rewardState === 'already_granted' ? null : rewardPreview(main.rewardSpec),
            active: main.active === true,
            chapterId: main.chapterId || 0,
            sealName: main.sealName || '',
            steps: [
                {
                    key: 'ritual',
                    label: main.stepLabels?.ritual || QUEST_MAIN_D1.stepLabels.braziers,
                    progress: ritualDone,
                    required: ritual.length || 2,
                    done: ritual.length > 0 && ritualDone >= ritual.length,
                },
                {
                    key: 'boss',
                    label: main.stepLabels?.boss || QUEST_MAIN_D1.stepLabels.boss,
                    progress: bossStep?.done ? 1 : 0,
                    required: 1,
                    done: bossStep?.done === true,
                },
                {
                    key: 'final',
                    label: main.stepLabels?.final || QUEST_MAIN_D1.stepLabels.final,
                    progress: finalStep?.done ? 1 : 0,
                    required: 1,
                    done: finalStep?.done === true,
                    locked: !finalStep?.done && !(
                        ritual.length > 0 && ritualDone >= ritual.length && bossStep?.done
                    ),
                },
            ],
            complete: main.state === QUEST_TARGET_STATES.COMPLETED,
        } : null,
        sides,
        sideCount: sides.length,
        acceptedSides: sides.filter((entry) => entry.accepted).length,
        side: side ? {
            uid: side.uid,
            title: side.title,
            subtitle: side.subtitle,
            state: side.state,
            rewardState: side.rewardState,
            progress: side.progress,
            required: side.required,
            done: side.done,
        } : null,
        pending: pendingSnapshot(profile, 10),
    };
}

function pendingEntryId(receiptKey, kind) {
    return asText(`pending:${receiptKey}:${kind}`, 64);
}

function pushPending(quest, entry) {
    if (!quest || !entry || !entry.id) return null;
    if (quest.pending.some((item) => item.id === entry.id)) return null;
    // pending 软上限只影响极端溢出；正常奖励不覆盖、不丢项。
    quest.pending.push(entry);
    return entry;
}

/**
 * 确定并发放一次奖励。金币/材料直接入账，药水/装备受上限，失败时进入 pending。
 * 奖励、凭据和待领取写入同一 profile 快照；保存失败只标 dirty，不回滚内存。
 */
export function commitTargetReward(run, target, profile, host = null, options = {}) {
    const quest = profile?.quest || null;
    const receiptKey = asText(target?.receiptKey, QUEST_LIMITS.payloadTextLimit);
    if (!quest || !receiptKey) {
        if (target) target.rewardState = 'failed';
        return { granted: false, reason: 'no_profile', receiptKey, pendingCount: 0 };
    }
    if (quest.receipts.includes(receiptKey)
        || quest.pending.some((entry) => entry.sourceKey === receiptKey)) {
        target.rewardState = 'already_granted';
        return { granted: false, reason: 'receipt_exists', receiptKey, pendingCount: 0 };
    }
    const spec = target.rewardSpec || {};
    const depth = Math.max(1, Math.round(Number(run?.depth) || 1));
    const createdAt = Date.now();
    const applied = { gold: 0, material: false, potion: false, item: false, pending: 0 };

    const gold = Math.max(0, Math.round(Number(spec.gold) || 0));
    profile.gold = Math.max(0, Math.round((Number(profile.gold) || 0) + gold));
    diagnostics?.gold('quest_reward', profile.gold, gold);
    applied.gold = gold;

    if (spec.material) {
        const materialCount = clamp(Math.round(Number(spec.materialCount) || 1), 1, 9);
        let appliedCount = 0;
        for (let i = 0; i < materialCount; i++) {
            const result = typeof host?.addQuestMaterial === 'function'
                ? host.addQuestMaterial(spec.material)
                : { ok: false, reason: 'no_host' };
            if (result?.ok) appliedCount++;
            else break;
        }
        if (appliedCount >= materialCount) applied.material = true;
        else {
            const key = materialKey(spec.material);
            if (key) {
                const missing = Math.max(1, materialCount - appliedCount);
                const added = pushPending(quest, {
                    id: pendingEntryId(receiptKey, QUEST_PENDING_KINDS.MATERIAL),
                    kind: QUEST_PENDING_KINDS.MATERIAL,
                    materialKey: key,
                    count: clamp(missing, 1, 99),
                    sourceKey: receiptKey,
                    depth,
                    createdAt,
                });
                if (added) applied.pending++;
            }
        }
    }

    const potion = spec.potion;
    if (potion && Number(potion.count) > 0) {
        const result = typeof host?.addQuestPotion === 'function'
            ? host.addQuestPotion(potion.kind, potion.count)
            : { ok: false, reason: 'no_host' };
        if (result?.ok) applied.potion = true;
        else {
            const added = pushPending(quest, {
                id: pendingEntryId(receiptKey, QUEST_PENDING_KINDS.POTION),
                kind: QUEST_PENDING_KINDS.POTION,
                potionKind: potion.kind === 'mp' ? 'mp' : 'hp',
                count: clamp(Math.round(Number(potion.count) || 1), 1, 99),
                sourceKey: receiptKey,
                depth,
                createdAt,
            });
            if (added) applied.pending++;
        }
    }

    if (spec.item) {
        const result = typeof host?.addQuestItem === 'function'
            ? host.addQuestItem(spec.item)
            : { ok: false, reason: 'no_host' };
        if (result?.ok) applied.item = true;
        else {
            const added = pushPending(quest, {
                id: pendingEntryId(receiptKey, QUEST_PENDING_KINDS.ITEM),
                kind: QUEST_PENDING_KINDS.ITEM,
                item: spec.item,
                sourceKey: receiptKey,
                depth,
                createdAt,
            });
            if (added) applied.pending++;
        }
    }

    quest.receipts.push(receiptKey);
    if (quest.receipts.length > QUEST_LIMITS.receiptLimit) {
        quest.receipts = quest.receipts.slice(-QUEST_LIMITS.receiptLimit);
    }
    target.rewardState = applied.pending ? 'granted_pending' : 'granted';
    target.rewardApplied = { ...applied };

    let save = null;
    if (options.deferSave === true) {
        // 主线首通需要把奖励、凭据、首通与解锁写在同一份快照；由调用方统一保存。
        if (typeof host?.queueSave === 'function') host.queueSave();
        target.lastSave = null;
    } else {
        try {
            if (typeof host?.queueSave === 'function') host.queueSave();
            save = typeof host?.flushSave === 'function' ? host.flushSave(true) : null;
        } catch (error) {
            save = { ok: false, reason: 'save_exception' };
        }
        if (save) quest.saveState = save.ok === false ? 'dirty' : 'clean';
        target.lastSave = save ? { ok: save.ok !== false, reason: save.reason || '' } : null;
    }
    return {
        granted: true,
        receiptKey,
        applied,
        pendingCount: applied.pending,
        save: target.lastSave,
    };
}

function stepMatchesFact(step, fact) {
    if (!step || step.done || step.type !== fact.type) return false;
    const payload = fact.payload || {};
    if (fact.type === QUEST_FACT_TYPES.INTERACT_COMMITTED) {
        const allowed = step.targetUids || (step.targetUid ? [step.targetUid] : []);
        if (!allowed.length || !allowed.includes(payload.targetUid)) return false;
        if (step.stepKey && payload.stepKey && payload.stepKey !== step.stepKey) return false;
    }
    if (fact.type === QUEST_FACT_TYPES.MONSTER_KILLED) {
        if (step.monsterKey && payload.key !== step.monsterKey) return false;
        if (Array.isArray(step.rankIn) && !step.rankIn.includes(payload.rank || 'normal')) return false;
        // 任务召唤物只计入其控制目标，不喂给其它击杀目标（D06）。
        if (step.questSource && payload.questSource !== step.questSource) return false;
        if (!step.questSource && payload.questSource) return false;
        if (step.eliteMod) {
            const mods = Array.isArray(payload.eliteMods) ? payload.eliteMods : [];
            if (!mods.includes(step.eliteMod)) return false;
        }
    }
    if (fact.type === QUEST_FACT_TYPES.ITEM_PICKED) {
        if (step.questSource && payload.questSource !== step.questSource) return false;
        if (step.itemKind && payload.kind !== step.itemKind) return false;
    }
    return true;
}

function advanceUnbrokenSides(run, host) {
    const state = run?.quests;
    const main = findMainTarget(run);
    if (!state || !main || main.state !== QUEST_TARGET_STATES.COMPLETED) return [];
    const out = [];
    for (const target of state.targets || []) {
        if (target.kind !== QUEST_TARGET_KINDS.SIDE) continue;
        if (target.state !== QUEST_SIDE_STATES.ACCEPTED) continue;
        const step = (target.steps || []).find((entry) => entry.type === 'main.completed');
        if (!step || step.done) continue;
        if ((state.stats?.deaths || 0) > 0) {
            target.state = QUEST_SIDE_STATES.FAILED;
            target.active = false;
            out.push({ uid: target.uid, kind: target.kind, failed: true, reason: 'death' });
            continue;
        }
        step.progress = step.required;
        step.done = true;
        if (completeSideQuest(run, target, host?.profile || null, host)) {
            out.push({
                uid: target.uid,
                kind: target.kind,
                receiptKey: target.receiptKey,
                reward: target.rewardOutcome || null,
            });
        }
    }
    state.sideAccepted = countAcceptedSides(run);
    return out;
}

/** 按模板需要推进任务步骤；只处理已接受事实，重复/过期事实不在此重复计。 */
export function advanceTargets(run, fact, host = null) {
    const state = run?.quests;
    if (!state || state.ended || !fact || !fact.type) return [];
    const results = [];
    for (const target of state.targets) {
        if (!target || target.state !== QUEST_TARGET_STATES.ACCEPTED) continue;
        // 主线在教学结束前只生成不计数；避免教学期间的事实提前推进正式目标。
        if (target.kind === QUEST_TARGET_KINDS.MAIN && target.active === false) continue;
        let advanced = false;
        for (const step of target.steps || []) {
            if (step.type === 'main.completed' || !stepMatchesFact(step, fact)) continue;
            // 残片等有前置步骤的目标只在前置全部完成后才接受事实。
            if (!stepReady(target, step)) {
                // 前置未完成时接受事实但不占用去重键，补完仪式后可再次交互。
                const payload = fact.payload || {};
                const touched = (step.targetUids || (step.targetUid ? [step.targetUid] : []))
                    .includes(payload.targetUid);
                if (touched) {
                    state.facts.deferredKey = `:${payload.targetUid}:${step.stepKey || ''}`;
                }
                continue;
            }
            step.progress = Math.min(step.required, (Number(step.progress) || 0) + 1);
            if (step.progress >= step.required) step.done = true;
            advanced = true;
        }
        if (advanced) syncQuestObjects(run);
        if (!advanced || !(target.steps || []).every((step) => step.done)) continue;
        state.counters.targetsCompleted++;
        if (target.kind === QUEST_TARGET_KINDS.MAIN) {
            target.state = QUEST_TARGET_STATES.COMPLETED;
            target.completedAt = Math.round(Number(run.clockMs) || 0);
            // 主线奖励与开门只由 world.commitFloorClear 的唯一入口提交。
            results.push({ uid: target.uid, kind: target.kind, mainCompleted: true, receiptKey: target.receiptKey, reward: null });
            results.push(...advanceUnbrokenSides(run, host));
            continue;
        }
        if (completeSideQuest(run, target, host?.profile || null, host)) {
            results.push({
                uid: target.uid,
                kind: target.kind,
                receiptKey: target.receiptKey,
                reward: target.rewardOutcome || null,
            });
        }
    }
    return results;
}

/** 领取待领取奖励；只有实际入包/入堆叠/入药水成功后才会移除 pending。 */
export function claimPendingReward(profile, pendingId, host = null) {
    const quest = profile?.quest || null;
    if (!quest) return { ok: false, reason: 'no_profile' };
    const id = asText(pendingId, 64);
    const index = quest.pending.findIndex((entry) => entry.id === id);
    if (index < 0) return { ok: false, reason: 'not_found', pendingId: id, pendingCount: quest.pending.length };
    const entry = quest.pending[index];
    let result = { ok: false, reason: 'unsupported' };
    if (entry.kind === QUEST_PENDING_KINDS.ITEM) {
        result = typeof host?.addQuestItem === 'function'
            ? host.addQuestItem(entry.item)
            : { ok: false, reason: 'no_host' };
    } else if (entry.kind === QUEST_PENDING_KINDS.POTION) {
        result = typeof host?.addQuestPotion === 'function'
            ? host.addQuestPotion(entry.potionKind, entry.count)
            : { ok: false, reason: 'no_host' };
    } else if (entry.kind === QUEST_PENDING_KINDS.MATERIAL) {
        const item = stackItemFromMaterialKey(entry.materialKey, entry.count);
        result = item && typeof host?.addQuestMaterial === 'function'
            ? host.addQuestMaterial(item)
            : { ok: false, reason: 'invalid_material' };
    } else if (entry.kind === QUEST_PENDING_KINDS.CHOICE) {
        return { ok: false, reason: 'choice_required', pendingId: id, pendingCount: quest.pending.length };
    }
    if (!result?.ok) {
        return {
            ok: false,
            reason: result?.reason || 'claim_failed',
            pendingId: id,
            kind: entry.kind,
            pendingCount: quest.pending.length,
        };
    }
    quest.pending.splice(index, 1);
    let save = null;
    try {
        if (typeof host?.queueSave === 'function') host.queueSave();
        save = typeof host?.flushSave === 'function' ? host.flushSave(true) : null;
    } catch (error) {
        save = { ok: false, reason: 'save_exception' };
    }
    if (save) quest.saveState = save.ok === false ? 'dirty' : 'clean';
    return {
        ok: true,
        reason: '',
        pendingId: id,
        kind: entry.kind,
        pendingCount: quest.pending.length,
        save: save ? { ok: save.ok !== false, reason: save.reason || '' } : null,
    };
}

/** 只读投影：任务实例与步骤，不回传奖励物品内部对象。 */
export function targetSnapshot(run, limit = 4) {
    const targets = run?.quests?.targets || [];
    return targets.slice(0, limit).map((target) => ({
        uid: target.uid,
        template: target.template,
        templateId: target.templateId || '',
        kind: target.kind,
        title: target.title,
        active: target.active !== false,
        slot: target.slot ?? -1,
        lightweight: target.lightweight === true,
        autoAccepted: target.autoAccepted === true,
        backfill: target.backfill !== false,
        state: target.state,
        objectUid: target.objectUid || '',
        receiptKey: target.receiptKey || '',
        rewardState: target.rewardState || '',
        spawnedCount: target.spawnedCount || 0,
        steps: (target.steps || []).map((step) => ({
            key: step.key,
            type: step.type,
            required: step.required,
            progress: step.progress,
            done: step.done === true,
        })),
    }));
}

/** 只读投影：待领取奖励摘要。 */
/**
 * S07.3：选择二选一奖励。合法选项成功承载后才移除 pending 并写章节凭据；
 * 满包/材料无效时保留原 pending，不自动默认、不转金币。
 */
export function choosePendingReward(profile, pendingId, optionId, host = null) {
    const quest = profile?.quest || null;
    if (!quest) return { ok: false, reason: 'no_profile' };
    const id = asText(pendingId, 64);
    const index = quest.pending.findIndex((entry) => entry.id === id);
    if (index < 0) return { ok: false, reason: 'not_found', pendingId: id, pendingCount: quest.pending.length };
    const entry = quest.pending[index];
    if (entry.kind !== QUEST_PENDING_KINDS.CHOICE) {
        return { ok: false, reason: 'wrong_kind', pendingId: id, kind: entry.kind, pendingCount: quest.pending.length };
    }
    const options = Array.isArray(entry.options) ? entry.options : [];
    const wanted = asText(optionId, 64);
    const option = options.find((item) => item.id === wanted) || null;
    if (!option) {
        return {
            ok: false, reason: 'invalid_option', pendingId: id,
            options: options.map((item) => item.id), pendingCount: quest.pending.length,
        };
    }
    let result = { ok: false, reason: 'unsupported' };
    if (option.kind === 'item') {
        result = typeof host?.addQuestItem === 'function'
            ? host.addQuestItem(option.item)
            : { ok: false, reason: 'no_host' };
    } else if (option.kind === 'material') {
        const item = stackItemFromMaterialKey(option.materialKey, option.count || 1);
        result = item && typeof host?.addQuestMaterial === 'function'
            ? host.addQuestMaterial(item)
            : { ok: false, reason: 'invalid_material' };
    } else if (option.kind === 'gold') {
        const amount = clamp(Math.round(Number(option.amount) || 0), 1, 999999);
        profile.gold = Math.max(0, Math.round((Number(profile.gold) || 0) + amount));
        diagnostics?.gold('quest_choice', profile.gold, amount);
        result = { ok: true, reason: '', amount };
    }
    if (!result?.ok) {
        return {
            ok: false,
            reason: result?.reason || 'choose_failed',
            pendingId: id,
            optionId: option.id,
            optionLabel: option.label,
            kind: entry.kind,
            pendingCount: quest.pending.length,
        };
    }
    quest.pending.splice(index, 1);
    const receiptKey = asText(entry.sourceKey, QUEST_LIMITS.payloadTextLimit);
    if (receiptKey && !quest.receipts.includes(receiptKey)) {
        quest.receipts.push(receiptKey);
        if (quest.receipts.length > QUEST_LIMITS.receiptLimit) {
            quest.receipts = quest.receipts.slice(-QUEST_LIMITS.receiptLimit);
        }
    }
    const chapterMatch = /^chapter:c(\d+)$/.exec(receiptKey);
    if (chapterMatch) {
        quest.chapters[chapterMatch[1]] = {
            ...(quest.chapters[chapterMatch[1]] || {}),
            cleared: true,
            rewardClaimed: true,
            echoTaken: true,
        };
    }
    let save = null;
    try {
        if (typeof host?.queueSave === 'function') host.queueSave();
        save = typeof host?.flushSave === 'function' ? host.flushSave(true) : null;
    } catch (error) {
        save = { ok: false, reason: 'save_exception' };
    }
    if (save) quest.saveState = save.ok === false ? 'dirty' : 'clean';
    return {
        ok: true,
        reason: '',
        pendingId: id,
        optionId: option.id,
        optionLabel: option.label,
        kind: entry.kind,
        receiptKey,
        pendingCount: quest.pending.length,
        save: save ? { ok: save.ok !== false, reason: save.reason || '' } : null,
    };
}

export function pendingSnapshot(profile, limit = 10) {
    const pending = profile?.quest?.pending || [];
    return pending.slice(0, limit).map((entry) => ({
        id: entry.id,
        kind: entry.kind,
        sourceKey: entry.sourceKey || '',
        depth: entry.depth || 0,
        potionKind: entry.potionKind || '',
        materialKey: entry.materialKey || '',
        materialName: entry.materialKey ? (stackItemFromMaterialKey(entry.materialKey)?.name || '') : '',
        count: entry.count || 0,
        itemName: entry.item?.name || '',
        itemRarity: entry.item?.rarity || '',
        options: (entry.options || []).map((option) => ({
            id: option.id,
            kind: option.kind,
            label: option.label,
            itemName: option.item?.name || '',
            itemRarity: option.item?.rarity || '',
            materialKey: option.materialKey || '',
            amount: option.amount || 0,
        })),
    }));
}

export class QuestController {
    constructor(host = null) {
        this.host = host;
    }

    beginRun(run, options = {}) {
        run.quests = createRunQuestState({
            runId: run.runId,
            depth: run.depth,
            mode: options.mode || questModeForDepth(run.depth),
        });
        return run.quests;
    }

    /**
     * 同步消费一条世界事实：seq 水位 → 来源过滤 → 实体去重 → 计数。
     * 返回结果供调用方/诊断读取；不反向修改世界对象。
     */
    consumeFact(run, fact) {
        const state = run?.quests;
        if (!state || state.ended) return { accepted: false, reason: 'no_run' };
        if (!fact || !fact.type) return { accepted: false, reason: 'invalid_fact' };
        const seq = Math.max(0, Math.round(Number(fact.seq) || 0));
        if (seq && seq <= state.facts.processed) {
            state.facts.rejected++;
            state.counters.rejected++;
            return { accepted: false, reason: 'stale_seq' };
        }
        if (seq) state.facts.processed = seq;

        const verdict = classifyFact(fact);
        let dedupeKey = '';
        let reason = verdict.reason || '';
        if (verdict.accepted) {
            dedupeKey = factKey(fact);
            if (dedupeKey) {
                if (state.facts.keys[dedupeKey]) {
                    reason = 'duplicate_entity';
                } else if (state.facts.keyCount >= QUEST_LIMITS.entityKeyLimit) {
                    state.facts.overflow = true;
                    reason = 'dedupe_overflow';
                } else {
                    state.facts.keys[dedupeKey] = 1;
                    state.facts.keyCount++;
                }
            }
        }

        let accepted = verdict.accepted && !reason;
        let rewards = [];
        if (accepted) {
            if (verdict.counter) state.counters[verdict.counter]++;
            if (verdict.levels) state.counters.levelsGained += verdict.levels;
            applyFactStats(state, fact);
            // 只有真实成功且去重通过的事实才推进任务；重复/过期事实已在上面返回。
            rewards = advanceTargets(run, fact, this.host);
            // 前置步骤未完成时释放去重键：补完仪式后同一目标仍可再次交互。
            if (state.facts.deferredKey) {
                if (dedupeKey && state.facts.keys[dedupeKey]) {
                    delete state.facts.keys[dedupeKey];
                    state.facts.keyCount = Math.max(0, state.facts.keyCount - 1);
                }
                state.facts.deferredKey = '';
            }
        } else if (reason === 'duplicate_entity') {
            state.facts.duplicates++;
            state.counters.duplicates++;
        } else {
            state.facts.rejected++;
            state.counters.rejected++;
        }

        state.facts.last = {
            ...fact,
            accepted,
            reason,
        };
        return {
            accepted,
            reason,
            counter: verdict.counter || '',
            key: dedupeKey,
            counters: { ...state.counters },
            rewards,
        };
    }

    addInteractable(run, spec) {
        return addInteractable(run, spec);
    }

    interactables(run, player = null) {
        return interactableSnapshot(run, player);
    }

    commitInteract(run, targetUid, nowMs, options = {}) {
        return commitInteractable(run, targetUid, nowMs, options);
    }

    tickChannels(run, options = {}) {
        return tickInteractChannels(run, options);
    }

    cancelChannels(run, reason = '') {
        return cancelInteractChannels(run, reason);
    }

    syncObjects(run) {
        syncQuestObjects(run);
    }

    activateMain(run) {
        return activateMainQuest(run);
    }

    floor(run, profile = null) {
        return floorQuestSnapshot(run, profile);
    }

    commitMain(run, profile) {
        return commitMainReward(run, profile, this.host);
    }

    commitChapter(run, profile) {
        return commitChapterReward(run, profile, this.host);
    }

    mainTarget(run) {
        return findMainTarget(run);
    }

    sideTargets(run) {
        return (run?.quests?.targets || []).filter((target) => target.kind === QUEST_TARGET_KINDS.SIDE);
    }

    acceptSide(run, uid, profile = null) {
        return acceptSideQuest(run, uid, profile || this.host?.profile || null, this.host);
    }

    abandonSide(run, uid) {
        return abandonSideQuest(run, uid);
    }

    tickSides(run) {
        return tickSideQuests(run, this.host);
    }

    onRunEnd(run, reason = 'leave') {
        // 对象随 run 清理；即使任务状态已结束，也不把对象留到下一层。
        if (run) {
            if (Array.isArray(run.interactables)) run.interactables.length = 0;
            else run.interactables = [];
        }
        const state = run?.quests;
        if (!state || state.ended) return;
        state.ended = true;
        state.endedReason = reason;
        // 本层目标/增益随 run 结束清理；奖励与凭据在 profile.quest。
        state.targets = [];
        state.buffs = [];
        state.uncommitted = [];
        state.sideSlots = [];
        state.sideAccepted = 0;
        state.chapterReward = null;
        state.mainActive = false;
        state.mainQuestUid = '';
        state.sideQuestUid = '';
    }
}

export function questSummary(worldSystem) {
    const state = worldSystem?.world || {};
    const run = state.run || null;
    const profile = state.profile || null;
    const quest = profile?.quest || null;
    const runQuests = run?.quests || null;
    const area = typeof worldSystem?.activityContext === 'function'
        ? worldSystem.activityContext()
        : (state.area || 'none');
    return {
        area,
        mode: runQuests?.mode || 'none',
        runId: run?.runId || '',
        depth: run?.depth || 0,
        clockMs: Math.round(run?.clockMs || 0),
        questRngSeed: Number.isFinite(run?.questRngSeed) ? run.questRngSeed : null,
        factSeq: runQuests?.facts?.seq || 0,
        processedSeq: runQuests?.facts?.processed || 0,
        profileVersion: profile?.version || 0,
        questVersion: quest?.version || 0,
        firstClears: quest ? quest.firstClears.slice() : [],
        pendingCount: quest ? quest.pending.length : 0,
        receiptCount: quest ? quest.receipts.length : 0,
        targets: runQuests?.targets?.length || 0,
        targetState: runQuests?.targets?.[0]?.state || '',
        targetsCompleted: runQuests?.counters?.targetsCompleted || 0,
        interactables: run?.interactables?.length || 0,
        interactions: runQuests?.counters?.interactionsCommitted || 0,
        chapterId: (run && run.depth ? chapterForDepth(run.depth) : null)?.id || 0,
        chapterEnd: run && run.depth ? isChapterEndDepth(run.depth) : false,
        seals: {
            memory: quest?.fragments?.memory === true,
            life: quest?.fragments?.life === true,
            price: quest?.fragments?.price === true,
        },
        sideOffers: (runQuests?.targets || []).filter((target) => (
            target.kind === QUEST_TARGET_KINDS.SIDE && target.state === QUEST_SIDE_STATES.OFFERED
        )).length,
        sideAccepted: runQuests?.sideAccepted || 0,
        sideExpired: runQuests?.sideExpired || 0,
        sideDangerOffers: (runQuests?.targets || []).filter((target) => (
            target.kind === QUEST_TARGET_KINDS.SIDE && target.dangerous === true
            && target.state === QUEST_SIDE_STATES.OFFERED
        )).length,
        sideDangerAccepted: (runQuests?.targets || []).filter((target) => (
            target.kind === QUEST_TARGET_KINDS.SIDE && target.dangerous === true
            && target.state === QUEST_SIDE_STATES.ACCEPTED
        )).length,
        sideFailed: (runQuests?.targets || []).filter((target) => (
            target.kind === QUEST_TARGET_KINDS.SIDE && target.state === QUEST_SIDE_STATES.FAILED
        )).length,
        sideTemplates: (runQuests?.targets || [])
            .filter((target) => target.kind === QUEST_TARGET_KINDS.SIDE)
            .map((target) => `${target.templateId}:${target.state}`),
    };
}

/** 只读迁移快照的字段选择器，自测与交接文档共用。 */
export function questProfileSnapshot(profile) {
    const quest = profile?.quest || null;
    return {
        maxDepth: profile?.maxDepth || 0,
        selectedDepth: profile?.selectedDepth || 0,
        gold: profile?.gold || 0,
        level: profile?.level || 0,
        inventoryCount: profile?.inventory?.length || 0,
        stashCount: profile?.stash?.length || 0,
        tutorialStep: profile?.tutorial?.step || 'none',
        questVersion: quest?.version || 0,
        firstClears: quest ? quest.firstClears.slice() : [],
        pendingCount: quest ? quest.pending.length : 0,
        receiptCount: quest ? quest.receipts.length : 0,
        echoStacks: quest?.echo?.stacks || 0,
        compat: quest?.compat || 'none',
        saveState: quest?.saveState || 'none',
    };
}
