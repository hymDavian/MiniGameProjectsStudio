/**
 * 暗黑回响 · 世界系统
 * 手动移动/瞄准/攻击、随机地牢、怪物 AI、技能、掉落、营地与存档。
 */

import { getClass } from './data/classes.js';
import { BOSSES, BOSS_BY_KEY, ELITE_MODS, MONSTERS, pickBoss } from './data/monsters.js';
import { bossSpecialDropForKey } from './data/bossLoot.js';
import {
    generateDungeon, isWalkable, markVisibility, moveCircle, hasLineOfSight,
    reachableRooms, openPointInRoom, roomCenter, TILE, MAP_W, MAP_H,
} from './dungeon.js';
import { createRng, hashString, makeSeed } from './rng.js';
import { addEmberXp, emberModsText } from './ember.js';
import { addWeeklyProgress, claimWeeklyGoal as claimWeeklyGoalState } from './weeklyRift.js';
import { applyChallengePlayerMods, challengeClearGold, challengeForDepth } from './challengeAffixes.js';
import { awardEcho, ECHO_RULES, cosmeticById, ensureEchoHandbook, echoPoints } from './echoHandbook.js';
import { spawnFloorEvent, resolveEvent } from './events.js';
import {
    CHALLENGE_BOARDS, challengeBoard, challengeErrorText, loadMyChallengeScores,
    localChallengeRecords, openChallengeBoard as openPlatformChallengeBoard,
    submitChallengeScores as submitPlatformChallengeScores,
} from './challengeBoards.js';
import { TutorialGuide } from './tutorial.js';
import {
    QuestController, boundFactPayload, addInteractable, objectInteractCandidates,
    rankInteractCandidates, claimPendingReward,
    beginFloorQuest, activateMainQuest, syncQuestObjects, floorQuestSnapshot,
    findMainTarget, findSideTarget, generateSideQuests, acceptSideQuest, abandonSideQuest,
    tickSideQuests, commitChapterReward, commitDeferredChapterReward, choosePendingReward,
    milestoneForDepth,
} from './quests.js';
import {
    QUEST_INTERACT, QUEST_INTERACT_SOURCES, QUEST_OBJECT_ROLES, QUEST_FACT_TYPES,
    QUEST_MAIN_D1, QUEST_TARGET_STATES, QUEST_TARGET_KINDS, QUEST_MODE, QUEST_LIMITS,
    isCoveredDepth, chapterForDepth, isChapterEndDepth, ritualForDepth, bossKeyForDepth,
    chapterHasSeal, chapterRewardDeferred, QUEST_TITLE_FINALE, QUEST_ENDLESS_UNLOCK_DEPTH,
    QUEST_GUIDE, QUEST_CODEX,
} from './data/quests.js';
import {
    voiceCandidates, voiceBlockedReason, recommendNext, deathAdvice, pendingEntryLabel,
} from './guidance.js';
import { isLoadingBlocking } from './loading.js';
import {
    CAMP_W, CAMP_H, createCampMap, campSpawnPoint, moveCampCircle,
    nearestCampStation, campStationAtPoint, campStationById, campSnapshot,
} from './camp.js';
import { materialKey, stackItemFromMaterialKey } from './itemFactory.js';
import { dropItemCount, guaranteedDropRarity } from './dropPolicy.js';
import { diagnostics } from './stageDiagnostics.js';
import {
    WORLDSTONE_KEY, applyWorldstoneEnhance, applyWorldstoneUnbind, challengeDeepest,
    emptyWorldstone, hasWorldstoneInvestment, matchWorldstoneRecipe, rememberWorldstoneDepth,
    rollWorldstoneShard, worldstoneDropChance, worldstoneCycleCount, worldstoneMonsterMultipliers, worldstoneSkillBonus,
} from './worldstone.js';
import {
    addStackMaterial, availableCount, consumeMaterialUnits, materialUnit, resolveCubeItems,
    markTutorialReceived, stackCount,
} from './stackInventory.js';
import {
    INVENTORY_SIZE, addExperience, addToInventory, createProfile, currentAura, cycleAura,
    deriveStats, effectiveSkillRank, equipItem, equipToBear, unequipBearSlot, expToNext, moveToStash, spendSkillPoint, takeFromStash, sprintStaminaMax,
    trackBestItem, unequipSlot, removeFromInventory, activeSetBonuses, addToStash, stashCapacity,
    getSetAwake, addSetAwakeProgress, SET_AWAKE_MAX_TIER,
    hasMilestoneClaim, markMilestoneClaimed,
} from './player.js';
import {
    DEFAULT_BRANCH_ID, getBranchDef, resolveBranch, resolveBranchId, setProfileBranch, snapshotBranchesToRun,
} from './skillBranches.js';
import {
    startPayments, refreshWallet, buyProduct, recoverPurchase, exchangeProduct,
    walletAmount, walletEntitlement, disconnectPayments, isProductAvailable,
} from './payments.js';
import {
    addItemToList, canEquip, canRepairItem, createEquipment, createSetItem, createUniqueItem, durabilityStatus,
    findItemById, itemRarityColor, makeGem, makeRune, removeItemById, repairCost, repairItemDurability,
    rollDropItem, rollGem, rollRune, sellPrice, socketItem, wearDurability,
    canRerollAffixes, affixRerollCost, itemStats, isItemBroken,
} from './itemFactory.js';
import {
    applySocketCount, canStorePaidItem, craftServiceItem, grantPaidItem, makeRuneServiceItem,
    serviceResultText, validateSocketService,
} from './paidServices.js';
import {
    adRewardState, disconnectAdRewards, startAdRewards, watchAdAndClaimEmber,
    watchRewardAdOnly,
} from './adRewards.js';
import {
    acquireBlessing, blessingConfig, blessingHas, blessingQuery, blessingRerollTotal,
    blessingSnapshot, blessingStatMods, collectBlessingProcs, createBlessingRuntime,
    drawBlessingOptions, drawExtraBlessing, markBlessingProc, markBlessingShrine,
    noteBlessingExtra, noteBlessingReroll, releaseBlessings, tickBlessings,
    restoreBlessingRuntime,
} from './blessings.js';
import { dispatchItemEffects, registerItemEffectHandler } from './itemEffects.js';
import {
    clearAllRunCheckpoints, clearRunCheckpoint, loadRunCheckpoint, loadRunCheckpointSummary,
    saveRunCheckpoint,
} from './runCheckpoint.js';
import {
    listCorruptBackupKeys, loadJson, loadJsonDetailed, readRawStorageKey, removeSave, saveJson, writeRawSave,
} from '../core/save.js';
import { backupBeforeChange, CLOUD_BACKUP, loadLocalSlots, MIGRATION_BACKUP, recoveryCandidate } from './saveMigration.js';
import {
    cachedAuth, clearCachedAuth, cloudCheckSession, cloudLoadProfile, cloudLogin, cloudSaveAvailable, cloudSaveProfile,
} from '../services/CloudSaveService.js';
import { clamp, RARITIES } from './data/core.js';
import { RUNES, RUNE_INDEX, BASE_BY_KEY, SETS, UNIQUES } from './data/items.js';
import { TUNING } from '../config/tuning.js';
import { isFloatingEnabled, sanitizeFloatingSettings, FLOATING_CATEGORIES } from './floatingCategories.js';
import { SELL_RARITY_GROUPS, sanitizeSellSettings, matchesSellFilter } from './sellFilter.js';
import {
    SUB_ATTR_RESPEC_CODE, SUB_ATTR_RESPEC_FALLBACK_COST, SUB_ATTRIBUTE_BY_ID,
    allocatedSubAttrPoints, availableSubAttrPoints, respecSubAttributes, spendSubAttrPoint, subAttrStartLevel, totalSubAttrPoints,
} from './subAttributes.js';
import {
    spawnTraps, updateTrap, activeTargets, monsterTrapMult, monsterImmuneToTrapControl,
    rockLanding, unitInRadius,
} from './traps.js';
import { moveToSharedStash, takeFromSharedStash } from './sharedStash.js';
import {
    BASE_SLOT_COUNT, MAX_SLOT_COUNT, SAVE_KEY, SAVE_SLOTS_KEY,
    CHARACTER_SLOT_CODE, CHARACTER_SLOT_TOKEN,
    emptySlots, emptyLeaderboardState,
    norm, dist, angleDiff, signedAngleDiff, turnAngleToward, uid, isValuableItem,
} from './worldUtils.js';
import {
    controlFactor as calcControlFactor,
    vulnResist as calcVulnResist,
    allyAttackInterval as calcAllyAttackInterval,
    allyMoveSpeed as calcAllyMoveSpeed,
    allyAttackRange as calcAllyAttackRange,
} from './worldCombatUtils.js';
import { createInitialWorld } from './worldInitialState.js';
import {
    buildSlotsSaveSnapshot, serializeCloudPayloadSnapshot, parseCloudPayloadSnapshot,
    normalizeCloudPayload, validSlotsPayload, findFirstEmptySlot, buildSlotMetaEntries, collectCheckpointSnapshot,
} from './worldSaveCore.js';

export { createInitialWorld };

const SAVE_INTERVAL = 10000;
const UI_INTERVAL = 90;
const VIS_INTERVAL = 130;

/**
 * 原地压缩数组：保留 keep 判定为真的元素。
 * 替代每帧 `filter` 生成新数组，减少短命对象与 GC 抖动；顺序与原数组一致。
 */
function compactInPlace(arr, keep) {
    let w = 0;
    for (let i = 0; i < arr.length; i++) {
        const v = arr[i];
        if (keep(v)) arr[w++] = v;
    }
    arr.length = w;
}

/**
 * 战斗/施法/通道常驻路径的调试日志开关。
 * 仅自测夹具（__PM_SELF_TEST_ENABLED__）或预览调试（URL 带 ?gm=1）下开启；
 * 正式发布构建关闭，避免每命中/每施法在控制台刷日志带来的噪声与开销。
 */
const DEBUG_COMBAT_LOG = import.meta.env?.DEV === true && (typeof window !== 'undefined')
    && (window.__PM_SELF_TEST_ENABLED__ === true
        || (() => {
            try { return new URLSearchParams(window.location.search).get('gm') === '1'; }
            catch { return false; }
        })());
function combatLog(...args) {
    if (DEBUG_COMBAT_LOG) console.log(...args);
}
// 伤害回血飘字：同批（短窗口内多次命中）合并一条；合并后实际回血超过该值才显示。
const HEAL_FLOAT_MERGE_MS = 160;
const HEAL_FLOAT_MIN_POINTS = 10;
// B1a：叠审判标记的代表神圣技能来源。
const HOLY_MARK_SOURCES = ['holy_bolt', 'smite_charge'];

export class WorldSystem {
    constructor() {
        this.id = 'arpg-world';
        this.store = null;
        this.events = null;
        this.state = null;
        this.world = null;
        this.rng = createRng(makeSeed());
        this.time = 0;
        // 命中停顿截止时间（基于 this.time 毫秒时钟）；粗指针低端机关闭停顿。
        this.hitStopUntil = 0;
        this.lowPower = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
            && window.matchMedia('(pointer: coarse)').matches;
        this.saveDirty = false;
        this.saveMetaReady = false;
        this.saveTimer = 0;
        this.uiTimer = 0;
        this.visTimer = 0;
        this.questCueTimer = 0;
        this.sideTimer = 0;
        // 余烬之声：内存队列 + 可暂停的节流计时；已提示记录写入档案。
        this.voiceQueue = [];
        this.voiceTimer = 0;
        this.voiceCooldownMs = 0;
        // 自测夹具：仅在测试动作中指定本层支线模板；生产流程始终为 null。
        this.debugSideTemplates = null;
        this.input = null;
        this.sfx = null;
        this.offs = [];
        this.savedProfile = null;
        this.savedProfiles = emptySlots();
        // 账号级公共库：跨角色槽共享，随角色槽负载保存到 SAVE_SLOTS_KEY。
        this.sharedStash = [];
        // 本地存档最近一次写入时间；用于与云端 savedAt 做冲突判定，绝不静默覆盖更新的本地进度。
        this.localSavedAt = 0;
        this.activeSlot = 0;
        this.maxSlots = BASE_SLOT_COUNT;
        this.testMove = null;
        // 控制器通过 host 端口领取奖励；host 就是本 WorldSystem 实例。
        this.quests = new QuestController(this);
        this.lastSave = null;
        this.cloud = {
            available: cloudSaveAvailable(),
            authed: !!cachedAuth(),
            uid: cachedAuth()?.uid || '',
            name: cachedAuth()?.name || '',
            avatar: cachedAuth()?.avatar || '',
            status: cloudSaveAvailable() ? (cachedAuth() ? 'ready' : 'anonymous') : 'unsupported',
            message: '',
            lastUploadAt: 0,
            pendingUpload: false,
            retryTimer: 0,
            retryCount: 0,
        };
        this.runSerial = 0;
        // 职业试玩只使用临时档案，期间禁止任何存档写入。
        this.demoActive = false;
        // 挑战榜提交串行化：避免同一局多次结算时状态互相覆盖。
        this.challengeSubmitChain = Promise.resolve();
        // B3 机制暗金执行器绑定（注册表描述在 itemEffects.js，执行器在本层）。
        this.registerItemEffectHandlers();
    }

    /** 绑定机制暗金执行器；handler 首参为 WorldSystem 实例，委托到原型方法。 */
    registerItemEffectHandlers() {
        registerItemEffectHandler('ember_reaper', (w, run, ctx) => w.fxEmberReaper(run, ctx));
        registerItemEffectHandler('chain_relic', (w, run, ctx) => w.fxChainRelic(run, ctx));
        registerItemEffectHandler('ash_veil', (w, run) => w.fxAshVeil(run));
        registerItemEffectHandler('judge_circlet', (w, run, ctx) => w.fxJudgeCirclet(run, ctx));
        registerItemEffectHandler('retort_grip', (w, run) => w.fxRetortGrip(run));
        registerItemEffectHandler('sanctuary_signet', (w, run) => w.fxSanctuarySignet(run));
        registerItemEffectHandler('blood_ring', (w, run) => w.fxBloodRing(run));
        registerItemEffectHandler('skull_splitter', (w, run, ctx) => w.fxSkullSplitter(run, ctx));
        registerItemEffectHandler('giant_bane', (w, run, ctx) => w.fxGiantBane(run, ctx));
        registerItemEffectHandler('pack_call', (w, run) => w.fxPackCall(run));
        registerItemEffectHandler('moss_carapace', (w, run) => w.fxMossCarapace(run));
        registerItemEffectHandler('spring_root', (w, run) => w.fxSpringRoot(run));
        registerItemEffectHandler('grab_line', (w, run) => w.fxGrabLine(run));
    }

    /** 兼容热重载或旧内存状态：缺少排行榜字段时补齐，不回写角色存档。 */
    ensureLeaderboardState() {
        const ui = this.world?.ui;
        if (!ui) return emptyLeaderboardState();
        if (!ui.leaderboard || typeof ui.leaderboard !== 'object') {
            ui.leaderboard = emptyLeaderboardState();
        }
        return ui.leaderboard;
    }

    /** 奖励账本读取当前角色档案的端口；无档案时返回 null。 */
    get profile() {
        return this.world?.profile || null;
    }

    async init(ctx) {
        this.store = ctx.store;
        this.events = ctx.events;
        this.state = ctx.state;
        this.world = this.store.get();
        this.ensureLeaderboardState();
        this.tutorial = new TutorialGuide(this);
        await this.loadSavedProfile();
        if (!this.saveBlocked) void this.bootCloud().finally(() => this.notify());
        this.bindEvents();
        // 移动端切后台/刷新/关闭页面时补一次检查点，保证下一次进入能继续本层。
        this.pageHideHandler = () => {
            this.saveCurrentRunCheckpoint('pagehide');
            this.flushSave(true);
        };
        this.visibilityHandler = () => {
            if (typeof document !== 'undefined' && document.hidden) {
                this.saveCurrentRunCheckpoint('hidden');
                this.flushSave(true);
            }
        };
        if (typeof window !== 'undefined') {
            window.addEventListener('pagehide', this.pageHideHandler);
            window.addEventListener('beforeunload', this.pageHideHandler);
        }
        if (typeof document !== 'undefined') {
            document.addEventListener('visibilitychange', this.visibilityHandler);
        }
        void this.initPayments();
        void this.initAds();
    }

    teardown() {
        for (const off of this.offs.splice(0)) off();
        if (this.cloud.retryTimer) {
            clearTimeout(this.cloud.retryTimer);
            this.cloud.retryTimer = 0;
        }
        if (typeof window !== 'undefined' && this.pageHideHandler) {
            window.removeEventListener('pagehide', this.pageHideHandler);
            window.removeEventListener('beforeunload', this.pageHideHandler);
        }
        if (typeof document !== 'undefined' && this.visibilityHandler) {
            document.removeEventListener('visibilitychange', this.visibilityHandler);
        }
        this.saveCurrentRunCheckpoint('teardown');
        disconnectPayments();
        disconnectAdRewards();
        this.flushSave(true);
    }

    on(name, fn) {
        this.offs.push(this.events.on(name, fn));
    }

    toast(text, tone = 'info', big = false) {
        this.events.emit('ui:toast', { text, tone, big });
    }

    emitTest(name, payload) {
        // 自测/观察事件统一使用点号小写名；不要再发冒号原名，
        // 否则 game:equip / game:socket 会命中输入处理器并重复执行一次。
        const safe = name.replace(/:/g, '.').toLowerCase();
        this.events.emit(safe, payload);
    }

    notify() {
        this.store.mutate(() => {});
    }

    refreshUI() {
        this.world.ui.panelRev++;
        this.notify();
    }

    /** 损坏存档先备份，绝不静默当空档：备份键形如 darkEchoProfiles.corrupt.<时间戳>。 */
    backupCorruptSave(key, raw, label) {
        const shortName = (storageKey) => storageKey.slice(storageKey.indexOf(`${key}.corrupt.`));
        // 同一份损坏原文只备份一次：玩家反复启动却一直不存档时，不能每次启动都新增一个备份键。
        const reused = listCorruptBackupKeys(key)
            .find((storageKey) => readRawStorageKey(storageKey) === raw);
        if (reused) {
            this.saveNotice = `${label}已损坏，原文已备份（${shortName(reused)}）`;
            return { ok: true, reason: '', reused: true };
        }
        const stamp = Date.now();
        const backupKey = `${key}.corrupt.${stamp}`;
        const result = writeRawSave(backupKey, raw);
        this.saveNotice = result.ok
            ? `${label}已损坏，原文已备份（${backupKey}）`
            : `${label}已损坏，且无法写入备份`;
        return result;
    }

    installSlots(normalized, savedAt) {
        this.savedProfiles = normalized.slots;
        this.activeSlot = normalized.activeSlot;
        this.sharedStash = normalized.sharedStash;
        this.localSavedAt = savedAt;
        this.refreshSlotMeta();
        this.refreshRunCheckpoint();
    }

    async loadSavedProfile() {
        this.saveNotice = '';
        this.recovery = null;
        const result = await loadLocalSlots();
        this.saveBlocked = !result.ok;
        if (!result.ok) {
            const messages = {
                invalid_slots: '存档格式异常或版本过新',
                migration_failed: '旧档转换失败',
                quota_exceeded: '本地存储已满',
                backup_failed: '旧档备份校验失败',
                save_changed: '存档已在其他页面更新',
            };
            if (result.reason === 'corrupt') {
                const backup = this.backupCorruptSave(result.key, result.raw, '角色存档');
                if (backup.ok && result.key === SAVE_SLOTS_KEY) {
                    const candidate = await recoveryCandidate();
                    if (candidate) this.recovery = { ...candidate, damaged: result.raw };
                }
            } else this.saveNotice = messages[result.reason] || '本地存储不可用';
            this.saveNotice += '。已暂停写入，原档未覆盖，请重试。';
        } else if (result.migrated) {
            this.saveNotice = '已备份并迁移旧角色存档';
        }
        if (result.normalized) this.installSlots(result.normalized, result.savedAt);
        else this.refreshSlotMeta();
        this.world.meta.saveBlocked = this.saveBlocked;
        this.world.meta.saveNotice = this.saveNotice;
        this.world.meta.saveError = '';
        if (this.saveNotice) this.toast(this.saveNotice, 'warn', true);
    }

    restoreLocalBackup() {
        const copy = this.recovery;
        if (!this.saveBlocked || !copy || this.world.profile) return;
        if (loadJsonDetailed(SAVE_SLOTS_KEY, null).raw !== copy.damaged) {
            this.toast('存档已变化，请重新加载后再试', 'warn');
            return;
        }
        const savedAt = Date.now();
        const result = saveJson(SAVE_SLOTS_KEY, buildSlotsSaveSnapshot({
            ...copy.normalized, savedProfiles: copy.normalized.slots, savedAt,
        }));
        if (!result.ok) return this.reportStorageFailure(result.reason);
        clearAllRunCheckpoints();
        this.recovery = null;
        this.saveBlocked = false;
        this.installSlots(copy.normalized, savedAt);
        Object.assign(this.world.meta, { saveError: '', saveBlocked: false, saveNotice: '已从本地副本恢复角色，损坏原文仍保留。' });
        this.notify();
    }

    saveSlots(syncAlias = false) {
        if (this.saveBlocked) return { ok: false, reason: 'save_blocked' };
        const savedAt = Date.now();
        const result = saveJson(SAVE_SLOTS_KEY, buildSlotsSaveSnapshot({
            activeSlot: this.activeSlot, savedProfiles: this.savedProfiles, sharedStash: this.sharedStash, savedAt,
        }));
        if (!result.ok) {
            this.reportStorageFailure(result.reason);
            return result;
        }
        this.localSavedAt = savedAt;
        this.world.meta.saveError = '';
        // 标签元数据只需本次会话写一次；周期性存档不再重复序列化同一份映射。
        if (!this.saveMetaReady) {
            const labels = {};
            for (let slot = 0; slot < MAX_SLOT_COUNT; slot++) {
                labels[`slots.${slot}.stackInventory`] = `角色槽 ${slot + 1} · 堆叠材料库存`;
                labels[`slots.${slot}.tutorial.received`] = `角色槽 ${slot + 1} · 教学已领取`;
                labels[`slots.${slot}.tutorial.consumed`] = `角色槽 ${slot + 1} · 教学已消费`;
            }
            const oldLabels = loadJson('meta:keyLabelMap', {});
            const metaResult = saveJson('meta:keyLabelMap', { version: 1, updatedAt: Date.now(),
                keyLabels: Object.assign({}, oldLabels?.keyLabels, { [SAVE_SLOTS_KEY]: '角色槽存档', [SAVE_KEY]: '当前角色存档',
                    stackInventory: '堆叠材料库存' }), labels: Object.assign({}, oldLabels?.labels, labels) });
            if (metaResult.ok !== false) this.saveMetaReady = true;
        }
        // 兼容旧档的当前角色副本只在强制保存（切后台/退出/切槽）时同步，
        // 避免每 10 秒重复写一份全量档案。
        if (syncAlias) {
            const active = this.savedProfiles[this.activeSlot] || this.savedProfiles.find(Boolean) || null;
            const alias = active ? saveJson(SAVE_KEY, active) : removeSave(SAVE_KEY);
            if (!alias.ok) this.world.meta.saveNotice = '角色槽已保存，旧版兼容副本更新失败';
        }
        return result;
    }

    /** 本地存储失败提示：菜单常驻显示 + 每分钟最多一次 toast。 */
    reportStorageFailure(reason) {
        this.world.meta.saveError = reason || 'storage_unavailable';
        // 立刻刷新菜单常驻提示：toast 被节流时，玩家回到菜单也必须看得到失败原因。
        this.notify();
        const now = Date.now();
        if (now - (this.lastStorageWarnAt || 0) < 60000) return;
        this.lastStorageWarnAt = now;
        this.toast(reason === 'quota_exceeded'
            ? '本地存储已满，本次进度可能无法保存'
            : '本地存储不可用，本次进度可能无法保存', 'warn', true);
    }

    serializeCloudPayload() {
        return serializeCloudPayloadSnapshot({
            activeSlot: this.activeSlot,
            savedProfiles: this.savedProfiles,
            sharedStash: this.sharedStash,
        });
    }

    /** 只解析云端负载，不改本地状态；解析失败返回 null。 */
    parseCloudPayload(text) {
        return parseCloudPayloadSnapshot(text);
    }

    async applyCloudPayload(parsed) {
        if (this.saveBlocked || this.world.profile || this.demoActive) return false;
        const payload = typeof parsed === 'string' ? this.parseCloudPayload(parsed) : parsed;
        let normalized;
        try { normalized = normalizeCloudPayload(payload); } catch { return false; }
        if (!normalized) return false;
        const current = loadJsonDetailed(SAVE_SLOTS_KEY, null);
        if (!current.ok) return false;
        if (current.raw) {
            if (!validSlotsPayload(current.data)) return false;
            const backup = await backupBeforeChange(CLOUD_BACKUP, current.raw);
            if (!backup.ok || this.world.profile || loadJsonDetailed(SAVE_SLOTS_KEY, null).raw !== current.raw) return false;
        }
        // 先提交本地，再切换内存；写入失败时继续使用原槽位、公共库和检查点。
        const savedAt = Number(payload.savedAt) || Date.now();
        const result = saveJson(SAVE_SLOTS_KEY, buildSlotsSaveSnapshot({
            ...normalized, savedProfiles: normalized.slots, savedAt,
        }));
        if (!result.ok) return false;
        for (let i = 0; i < MAX_SLOT_COUNT; i++) {
            const old = this.savedProfiles[i];
            const next = normalized.slots[i];
            if (!old || !next || old.createdAt !== next.createdAt || old.classId !== next.classId) clearRunCheckpoint(i);
        }
        this.installSlots(normalized, savedAt);
        return true;
    }

    /** 启动时先校验缓存的登录会话，再读云端；会话失效就退回匿名，避免"已登录却一直读失败"。 */
    async bootCloud() {
        if (!this.cloud.available) {
            await this.syncCloudOnBoot();
            return;
        }
        if (this.cloud.authed) {
            this.cloud.uploadBlocked = true;
            const session = await cloudCheckSession();
            if (!session.ok && session.reason === 'session_expired') {
                clearCachedAuth();
                this.cloud.authed = false;
                this.cloud.uid = '';
                this.cloud.name = '';
                this.cloud.avatar = '';
                this.cloud.status = 'anonymous';
                this.cloud.message = 'TapTap 登录已过期，请重新登录同步存档';
                this.cloud.uploadBlocked = false;
                return;
            }
        }
        await this.syncCloudOnBoot();
    }

    async syncCloudOnBoot() {
        if (!this.cloud.available || this.saveBlocked) return;
        if (!this.cloud.authed) {
            this.cloud.status = 'anonymous';
            this.cloud.message = '登录后可同步云端存档';
            return;
        }
        this.cloud.status = 'loading';
        this.cloud.uploadBlocked = true;
        this.cloud.message = '正在读取云端存档…';
        const localAtStart = this.localSavedAt;
        const remote = await cloudLoadProfile(SAVE_SLOTS_KEY);
        if (!remote.ok) {
            this.cloud.status = 'offline';
            const detail = remote.code ? `（${remote.code}）` : '';
            this.cloud.message = remote.reason === 'sdk_missing'
                ? '云存档不可用'
                : `云端读取失败${detail}，已使用本地存档`;
            return;
        }
        const parsed = this.parseCloudPayload(remote.data);
        if (!remote.data) {
            this.cloud.uploadBlocked = false;
            this.cloud.status = 'ready';
            this.cloud.message = '云端暂无存档，将以本地存档为准';
            return;
        }
        if (!validSlotsPayload(parsed)) {
            this.cloud.status = 'offline';
            this.cloud.message = '云端存档格式异常，已保留本地进度并暂停自动同步';
            return;
        }
        // 冲突判定：本地有进度且不比云端旧时保留本地并回写云端；
        // 只有云端更新（或本地为空）才用云端覆盖，避免未登录/离线期间的进度被旧云档吃掉。
        const remoteAt = Number(parsed.savedAt) || 0;
        if (this.localSavedAt !== localAtStart && remoteAt > localAtStart) {
            this.cloud.status = 'offline';
            this.cloud.message = '读取期间本地进度已变化，已暂停同步，请回主菜单重新同步';
            return;
        }
        const hasLocal = this.localSavedAt > 0 || this.savedProfiles.some(Boolean) || this.sharedStash.length > 0;
        if (hasLocal && this.localSavedAt >= remoteAt) {
            this.cloud.uploadBlocked = false;
            this.cloud.status = 'ready';
            this.cloud.message = '云端存档不比本地新，已保留本地存档';
            if (this.isAutoCloudUploadEnabled()) {
                const uploaded = await this.uploadCloudProfile('auto');
                if (uploaded.ok && uploaded.reason === '') this.cloud.message = '云端存档已与本地同步';
            } else {
                this.cloud.message = '已保留本地进度（自动上传已关闭）';
            }
            return;
        }
        if (await this.applyCloudPayload(parsed)) {
            this.cloud.uploadBlocked = false;
            this.cloud.status = 'ready';
            this.cloud.message = '云端存档已恢复';
            // 覆盖了本地已有进度时明确告知，避免玩家以为进度凭空消失。
            if (hasLocal) this.toast('已用云端存档覆盖本地进度', 'info');
        } else {
            this.cloud.status = 'offline';
            this.cloud.message = this.world.profile
                ? '角色已进入游戏，已暂停同步，请回主菜单重新同步'
                : '云档恢复失败，未替换本地进度，请检查存储空间后重试';
        }
    }

    /** 平台上传冷却或临时失败时排一次补传，保证退出前的进度最终落到云端。 */
    scheduleCloudUploadRetry(delayMs) {
        if (this.cloud.retryTimer) clearTimeout(this.cloud.retryTimer);
        // 持续失败不无限重试：超过上限后等下一次真实存档再触发。
        if (this.cloud.retryCount >= 5) return;
        this.cloud.retryCount += 1;
        const wait = Math.max(1000, Math.round(Number(delayMs) || 60000) + 500);
        this.cloud.retryTimer = setTimeout(() => {
            this.cloud.retryTimer = 0;
            if (this.demoActive || !this.cloud.available || !this.cloud.authed || !this.isAutoCloudUploadEnabled()) return;
            void this.uploadCloudProfile('auto');
        }, wait);
    }

    /** 清档 / 删槽后立即同步云端；失败时明确告知玩家云端仍是旧档。 */
    syncCloudAfterLocalDelete() {
        if (!this.cloud.available || !this.cloud.authed || this.demoActive) return;
        if (this.cloud.pendingUpload) {
            this.cloud.deleteQueued = true;
            return;
        }
        void this.uploadCloudProfile('manual').then((result) => {
            if (!result.ok || result.reason === 'pending' || result.reason === 'rate_limited') {
                this.toast('本地已清除，但云端存档未能同步；请稍后重新同步，避免旧档被恢复。', 'warn');
            }
        });
    }

    /** 自动上传总闸门：读取角色偏好。手动上传不经过此判断，永远可用。 */
    isAutoCloudUploadEnabled() {
        return (this.world?.profile || this.savedProfile)?.settings?.autoCloudUpload !== false;
    }

    async uploadCloudProfile(reason = 'auto') {
        if (this.saveBlocked || this.cloud.uploadBlocked) return { ok: false, reason: 'sync_blocked' };
        if (!this.cloud.available || !this.cloud.authed || this.demoActive) {
            return { ok: false, reason: this.demoActive ? 'demo' : 'not_authed' };
        }
        if (this.cloud.pendingUpload) return { ok: true, reason: 'pending' };
        this.cloud.pendingUpload = true;
        try {
            const result = await cloudSaveProfile(SAVE_SLOTS_KEY, this.serializeCloudPayload());
            if (result.ok && result.reason === 'rate_limited') {
                // 冷却中：请求没有真正落到云端，不能刷新 lastUploadAt，按平台给出的剩余时间补传。
                this.cloud.status = 'ready';
                this.cloud.message = result.message || '云端上传冷却中，稍后自动重试';
                this.scheduleCloudUploadRetry(result.retryAfterMs || 60000);
            } else if (result.ok) {
                this.cloud.status = 'ready';
                this.cloud.lastUploadAt = Date.now();
                this.cloud.retryCount = 0;
                this.cloud.message = reason === 'manual' ? '云端存档已更新' : '已自动同步云端';
            } else {
                this.cloud.status = 'offline';
                const detail = result.code ? `（${result.code}）` : '';
                this.cloud.message = result.reason === 'sdk_missing'
                    ? '云存档不可用'
                    : `云端保存失败${detail}，稍后重试`;
                // 失败也要补传：清档/删槽后若云端没同步，下次启动会把旧档恢复回来。
                if (result.reason !== 'sdk_missing') this.scheduleCloudUploadRetry(30000);
            }
            return result;
        } finally {
            this.cloud.pendingUpload = false;
            if (this.cloud.deleteQueued) {
                this.cloud.deleteQueued = false;
                this.syncCloudAfterLocalDelete();
            }
            this.notify();
        }
    }

    async loginCloud() {
        if (!this.cloud.available) {
            this.cloud.status = 'unsupported';
            this.cloud.message = '当前环境不支持 TapTap 云存档';
            return { ok: false, reason: 'sdk_missing' };
        }
        this.cloud.status = 'logging';
        this.cloud.message = '等待 TapTap 授权…';
        const result = await cloudLogin();
        if (result.ok) {
            this.cloud.authed = true;
            this.cloud.uid = result.uid;
            this.cloud.name = result.name || '';
            this.cloud.avatar = result.avatar || '';
            this.cloud.status = 'ready';
            this.cloud.message = `已登录：${result.name || 'TapTap 玩家'}`;
            await this.syncCloudOnBoot();
        } else {
            this.cloud.status = 'anonymous';
            this.cloud.message = result.message || '登录未完成';
        }
        return result;
    }

    refreshSlotMeta() {
        const wallet = this.world.ui.paid.wallet;
        const bonus = clamp(
            Math.floor(walletAmount(wallet, 'currency', CHARACTER_SLOT_TOKEN) || 0),
            0,
            MAX_SLOT_COUNT - BASE_SLOT_COUNT,
        );
        let highestUsed = -1;
        for (let i = MAX_SLOT_COUNT - 1; i >= 0; i--) {
            if (this.savedProfiles[i]) { highestUsed = i; break; }
        }
        this.maxSlots = Math.min(MAX_SLOT_COUNT, Math.max(BASE_SLOT_COUNT + bonus, highestUsed + 1));
        const meta = this.world.meta;
        meta.version = 2;
        meta.baseSlots = BASE_SLOT_COUNT;
        meta.maxSlots = this.maxSlots;
        meta.characterSlotBonus = bonus;
        meta.activeSlot = this.activeSlot;
        meta.slots = buildSlotMetaEntries(this.savedProfiles, this.maxSlots);
        meta.saveExists = this.savedProfiles.some(Boolean);
        meta.savedProfile = this.savedProfiles[this.activeSlot] || null;
        this.savedProfile = meta.savedProfile;
    }

    persistNow(force = false) {
        if (this.demoActive) return { ok: false, reason: 'demo', at: Date.now(), skipped: true };
        if (this.world.profile) {
            this.savedProfiles[this.activeSlot] = this.world.profile;
            this.savedProfile = this.world.profile;
        }
        this.activeSlot = clamp(this.activeSlot, 0, MAX_SLOT_COUNT - 1);
        const result = this.saveSlots(force);
        this.refreshSlotMeta();
        this.saveDirty = !result.ok;
        // 保存失败只保留可观察状态，不回滚内存奖励/进度；下一次保存会重试。
        if (this.world.profile?.quest) {
            this.world.profile.quest.saveState = result.ok ? 'clean' : 'dirty';
        }
        this.lastSave = { ok: result.ok, reason: result.reason || '', at: Date.now() };
        this.world.lastSave = this.lastSave;
        // 自动上传受设置闸门控制；关闭后本地存档照常写入，只是不再主动推云端。
        if (result.ok && this.isAutoCloudUploadEnabled()) void this.uploadCloudProfile('auto');
        return this.lastSave;
    }

    queueSave() {
        this.saveDirty = true;
    }

    flushSave(force = false) {
        if (this.demoActive) return { ok: false, reason: 'demo', at: Date.now(), skipped: true };
        if (!this.world.profile) return { ok: false, reason: 'no_profile', at: Date.now() };
        if (force || this.saveDirty) return this.persistNow(force);
        return this.lastSave
            ? Object.assign({}, this.lastSave, { skipped: true })
            : { ok: true, reason: '', at: Date.now(), skipped: true };
    }

    /* ------------------------------------------------------------------ */
    /* 层间检查点：只保存恢复本层的最小状态                               */
    /* ------------------------------------------------------------------ */

    refreshRunCheckpoint() {
        this.world.runCheckpoint = loadRunCheckpointSummary(this.activeSlot);
        return this.world.runCheckpoint;
    }

    clearActiveRunCheckpoint() {
        const slot = this.activeSlot;
        if (Number.isInteger(slot)) clearRunCheckpoint(slot);
        this.world.runCheckpoint = null;
    }

    clearRunCheckpointForSlot(slot) {
        if (Number.isInteger(slot)) clearRunCheckpoint(slot);
        if (slot === this.activeSlot) this.world.runCheckpoint = null;
    }

    /** 保存当前 run 的最小恢复态；不写 profile，也不序列化地图/怪物/掉落。 */
    saveCurrentRunCheckpoint(source = 'auto') {
        if (this.saveBlocked) return { ok: false, reason: 'save_blocked' };
        if (this.demoActive) return { ok: false, reason: 'demo' };
        const w = this.world;
        const run = w.run;
        const profile = w.profile;
        if (!run || !profile || run.checkpointSpent === true) return { ok: false, reason: 'skipped' };
        if (w.screen !== 'playing' || (run.player && (run.player.dead || run.player.hp <= 0))) {
            return { ok: false, reason: 'not_running' };
        }
        const checkpointSource = source === 'descend' ? 'descend' : (run.checkpointSource || 'expedition');
        const result = saveRunCheckpoint(this.activeSlot, collectCheckpointSnapshot(run, {
            depth: run.depth,
            seed: run.seed,
            source: checkpointSource,
        }));
        if (result.ok) {
            w.runCheckpoint = loadRunCheckpointSummary(this.activeSlot);
            this.emitTest('game.checkpointSaved', {
                depth: run.depth,
                source,
                blessings: run.blessings ? (run.blessings.instances || []).length : 0,
            });
        }
        return result;
    }

    /** 通关后把检查点前移到下一层入口；角色进度保留，首通不再重复结算。 */
    writeRunCheckpointForDepth(depth, seed, source = 'descend') {
        const w = this.world;
        const run = w.run;
        if (!run) return { ok: false, reason: 'no_run' };
        const result = saveRunCheckpoint(this.activeSlot, collectCheckpointSnapshot(run, {
            depth,
            seed,
            source,
        }));
        if (result.ok) w.runCheckpoint = loadRunCheckpointSummary(this.activeSlot);
        return result;
    }

    /**
     * 从层间检查点恢复：使用当前角色存档 + 检查点祝福/生命比例，
     * 由同一 seed 重建该层入口。检查点一次使用，避免反复刷新刷同一层。
     */
    resumeRunCheckpoint() {
        const w = this.world;
        const profile = w.profile;
        if (!profile) return { ok: false, reason: 'no_profile' };
        if (w.ui.blessingDraft) return { ok: false, reason: 'draft_open' };
        const checkpoint = loadRunCheckpoint(this.activeSlot);
        if (!checkpoint) {
            this.refreshRunCheckpoint();
            this.toast('没有可继续的远征检查点。', 'info');
            return { ok: false, reason: 'no_checkpoint' };
        }
        const depth = Math.max(1, Math.round(checkpoint.depth));
        if (depth > (profile.maxDepth || 1)) {
            this.clearActiveRunCheckpoint();
            this.toast('检查点深度已超过当前进度，已清理。', 'warn');
            return { ok: false, reason: 'depth_locked' };
        }
        const runtime = restoreBlessingRuntime(checkpoint.blessings);
        const continuous = checkpoint.source === 'descend';
        w.ui.openPanel = null;
        w.ui.panelReturn = null;
        w.ui.campAccess = false;
        w.ui.blessingDraft = null;
        w.ui.blessingPanel = false;
        w.ui.death = null;
        this.startRun(profile, depth, {
            seed: checkpoint.seed,
            continuous,
            resume: true,
            carry: runtime ? {
                blessings: runtime,
                hpRatio: checkpoint.hpRatio,
                manaRatio: checkpoint.manaRatio,
            } : null,
            checkpointBranches: checkpoint.skillBranches,
        });
        this.state.setState('playing');
        const cleared = clearRunCheckpoint(this.activeSlot);
        w.runCheckpoint = null;
        this.toast(`已回到第 ${depth} 层入口。本层检查点已使用，层内进度重新生成。`, 'good', true);
        this.emitTest('game.checkpointResumed', {
            depth,
            seed: checkpoint.seed,
            blessings: runtime ? (runtime.instances || []).length : 0,
            source: checkpoint.source,
            clearOk: cleared.ok !== false,
        });
        this.notify();
        return { ok: true, depth, seed: checkpoint.seed, source: checkpoint.source };
    }

    bindEvents() {
        this.on('tutorial:begin', () => this.tutorial.begin());
        this.on('tutorial:next', () => this.tutorial.next());
        this.on('tutorial:skip', () => this.tutorial.skip());
        this.on('tutorial:inspect', (p) => this.tutorial.inspect(p?.itemId));
        this.on('game:start', (p) => this.startNewGame(p?.classId, p?.overwrite, p?.slot, { direct: p?.direct === true }));
        this.on('game:classDemo', (p) => this.startClassDemo(p?.classId, p?.slot));
        this.on('game:classDemoStart', () => this.startFromClassDemo());
        this.on('game:classDemoCancel', () => this.cancelClassDemo());
        this.on('game:continue', () => this.continueGame());
        this.on('game:continueSlot', (p) => this.continueGame(p?.slot));
        this.on('game:selectSlot', (p) => this.selectSlot(p?.slot));
        this.on('game:deleteSlot', (p) => this.deleteSlot(p?.slot));
        this.on('game:resetSave', () => this.resetSave());
        this.on('game:restoreBackup', () => this.restoreLocalBackup());
        this.on('game:enterDungeon', (p) => this.enterDungeon(p?.depth, { draft: true }));
        this.on('game:resume', () => this.resumeRun());
        this.on('game:resumeCheckpoint', () => this.resumeRunCheckpoint());
        this.on('game:openPanel', (p) => this.openPanel(p?.panel));
        this.on('game:closePanel', () => this.closePanel());
        this.on('game:toMenu', () => this.toMenu());
        this.on('game:revive', () => this.reviveToCamp());
        this.on('game:reviveGold', () => this.reviveWithGold());
        this.on('game:echoBuy', (p) => this.buyEchoCosmetic(p?.id));
        this.on('game:echoEquip', (p) => this.equipEchoCosmetic(p?.id));
        this.on('game:retryRun', () => this.retryRunFromDeath());
        this.on('game:pickup', (p) => this.pickup(p?.itemId));
        this.on('game:interact', (p) => this.requestAnyInteract(p?.source || 'keyboard', p?.targetUid));
        this.on('game:claimQuest', (p) => this.claimQuestPending(p?.pendingId));
        this.on('game:questChoose', (p) => this.chooseQuestPending(p?.pendingId, p?.optionId));
        this.on('game:finaleContinue', () => this.finaleContinue());
        this.on('game:finaleReturn', () => this.finaleReturn());
        this.on('game:questAccept', (p) => this.acceptQuestSide(p?.uid));
        this.on('game:questAbandon', (p) => this.abandonQuestSide(p?.uid));
        this.on('game:voiceDismiss', () => this.dismissVoice());
        this.on('game:guideNext', (p) => this.runGuideAction(p || {}));
        this.on('game:openCodex', () => this.openCodex(this.world.ui.openPanel || ''));
        this.on('game:codexTab', (p) => this.setCodexPage(p?.page));
        this.on('game:codexTurn', (p) => this.codexTurn(p?.dir));
        this.on('game:closeCodex', () => this.closeCodex());
        this.on('game:deathAdvice', () => this.runDeathAdvice());
        this.on('game:usePotion', (p) => this.usePotion(p?.kind));
        this.on('game:useSkillPoint', (p) => this.useSkillPoint(p?.skillId));
        this.on('game:allocateSubAttr', (p) => this.allocateSubAttr(p?.key));
        this.on('game:respecSubAttr', () => this.respecSubAttr());
        this.on('game:setSkillBranch', (p) => this.setSkillBranch(p?.skillId, p?.branchId));
        this.on('game:equip', (p) => this.equip(p?.itemId));
        this.on('game:unequip', (p) => this.unequip(p?.slot));
        this.on('game:equipBear', (p) => this.equipBear(p?.itemId));
        this.on('game:unequipBear', (p) => this.unequipBear(p?.slot));
        this.on('game:repairItem', (p) => this.repairItem(p?.itemId));
        this.on('game:rerollItemAffixes', (p) => this.rerollItemAffixes(p?.itemId));
        this.on('game:weeklyClaim', (p) => this.claimWeeklyGoal(p?.goalId));
        this.on('game:repairAll', () => this.repairAllEquipment());
        this.on('game:sell', (p) => this.sell(p?.itemId, p?.source));
        this.on('game:sellJunk', () => this.sellJunk());
        this.on('game:smeltJunk', () => this.smeltJunk());
        this.on('game:exchangeRemains', () => this.exchangeRemainsForShard());
        this.on('game:toggleSellRarity', (p) => this.toggleSellRarity(p?.groupId));
        this.on('game:toggleSellClassOnly', () => this.toggleSellClassOnly());
        this.on('game:buyPotion', (p) => this.buyPotion(p?.kind));
        this.on('game:buyTownScroll', () => this.buyTownScroll());
        this.on('game:useTownScroll', () => this.useTownScroll());
        this.on('game:buyShopItem', (p) => this.buyShopItem(p?.index));
        this.on('game:gamble', () => this.gamble());
        this.on('game:cubeAdd', (p) => this.cubeAdd(p?.itemId));
        this.on('game:cubeAddMaterial', (p) => this.cubeAddMaterial(p?.materialKey));
        this.on('game:cubeRemove', (p) => this.cubeRemove(p?.itemId));
        this.on('game:cubeClear', () => this.cubeClear());
        this.on('game:cubeCraft', (p) => this.cubeCraft(p));
        this.on('game:socket', (p) => this.socketGem(p?.itemId, p?.socketableId));
        this.on('game:stash', (p) => this.stashItem(p?.itemId));
        this.on('game:takeStash', (p) => this.takeStashItem(p?.itemId));
        this.on('game:stashShared', (p) => this.stashSharedItem(p?.itemId));
        this.on('game:takeShared', (p) => this.takeSharedItem(p?.itemId));
        this.on('game:dropItem', (p) => this.dropItem(p?.itemId));
        this.on('game:setDepth', (p) => this.setDepth(p?.depth));
        this.on('game:toggleSound', () => this.toggleSound());
        this.on('game:toggleFloating', (p) => this.toggleFloating(p?.category));
        this.on('game:setAllFloating', (p) => this.setAllFloating(!!p?.on));
        this.on('game:toggleAutoCloudUpload', () => this.toggleAutoCloudUpload());
        this.on('game:sortInventory', () => this.sortInventory());
        this.on('game:refreshShop', () => this.refreshShop());
        this.on('game:cast', (p) => this.castSkill(p?.index, p?.aim, p || {}));
        this.on('game:pickupNearest', () => this.pickupNearest());
        this.on('game:tapWorld', (p) => this.tapWorld(p?.x, p?.y));
        this.on('game:buyPaid', (p) => this.buyPaid(p?.code));
        this.on('game:exchangePaid', (p) => this.exchangePaid(p?.code));
        this.on('game:servicePaid', (p) => this.buyPaidService(p?.service));
        this.on('game:watchAd', () => this.watchRewardAd());
        this.on('game:retryAds', () => this.initAds(true));
        this.on('game:recoverPaid', () => this.recoverPaid());
        this.on('game:refreshPaid', () => this.refreshPaidWallet());
        this.on('game:retryPaid', () => this.initPayments(true));
        // 挑战榜：营地页读取本人成绩，打开平台标准榜单页。
        this.on('game:refreshChallengeBoard', (p) => this.refreshChallengeBoard(p?.force === true));
        this.on('game:openChallengeBoard', (p) => this.openChallengeBoard(p?.boardId));
        // 回响祝福：选择草稿、构筑面板与地牢内 B 键统一走世界入口。
        this.on('game:openBlessingPanel', () => this.toggleBlessingPanel(true));
        this.on('game:closeBlessingPanel', () => this.toggleBlessingPanel(false));
        this.on('game:blessingSelect', (p) => this.selectBlessingDraft(p?.id));
        this.on('game:blessingRerollFree', () => this.rerollBlessingDraft('free'));
        this.on('game:blessingRerollAd', () => this.rerollBlessingDraft('ad'));
        this.on('game:blessingExtraAd', () => this.extraBlessingDraft('ad'));
        this.on('game:blessingExtraEmber', () => this.extraBlessingDraft('ember'));
        this.on('game:blessingConfirm', () => this.confirmBlessingDraft());
        this.on('game:blessingSkip', () => this.skipBlessingDraft());
        this.on('game:blessingClose', () => this.closeBlessingDraft());
    }

    /* ------------------------------------------------------------------ */
    /* 启动 / 营地                                                        */
    /* ------------------------------------------------------------------ */

    firstEmptySlot() {
        return findFirstEmptySlot(this.savedProfiles, this.maxSlots);
    }

    /** 只清理本局祝福；不写 profile，也不发放任何补偿。 */
    releaseRunBlessings(run, reason = '') {
        if (run && run.blessings) {
            releaseBlessings(run.blessings, reason);
            run.blessings = null;
        }
    }

    clearRunGuard(profile = this.world.profile) {
        if (!profile) return;
        profile.runGuard = { active: false, depth: 0, startedAt: 0, seed: 0, blessings: 0 };
    }

    markRunGuard(run) {
        const profile = this.world.profile;
        if (!profile || !run) return;
        const count = run.blessings ? (run.blessings.instances || []).length : 0;
        profile.runGuard = {
            active: true,
            depth: run.depth,
            startedAt: run.startTime || Date.now(),
            seed: run.seed || 0,
            blessings: count,
        };
        this.queueSave();
    }

    /** 图鉴只记录发现，不提供永久数值；返回本次是否为新发现。 */
    recordBlessingDiscovery(profile, result) {
        if (!profile || !result?.ok || result.fallback || !result.newDiscovery) return 0;
        const codex = profile.blessingCodex || (profile.blessingCodex = {
            version: 1, seen: [], bestRarity: '', runs: 0,
            bestRun: { depth: 0, blessings: 0, resonances: [] }, pendingExtra: 0,
        });
        if (!Array.isArray(codex.seen)) codex.seen = [];
        if (!codex.seen.includes(result.id)) {
            codex.seen.push(result.id);
            if (codex.seen.length > 200) codex.seen = codex.seen.slice(-200);
        }
        const order = ['common', 'rare', 'epic', 'legendary', 'curse'];
        if (!codex.bestRarity || order.indexOf(result.rarity) > order.indexOf(codex.bestRarity)) {
            codex.bestRarity = result.rarity;
        }
        return 1;
    }

    /** 通关也计入“单局祝福数”的本机最佳；只使用现有 blessingCodex 结构。 */
    recordRunBestBlessings(profile, run, depth) {
        const count = run?.blessings ? (run.blessings.instances || []).length : 0;
        if (!profile?.blessingCodex) return count;
        const codex = profile.blessingCodex;
        const best = codex.bestRun || { depth: 0, blessings: 0, resonances: [] };
        if (count > (best.blessings || 0)) {
            const snap = blessingSnapshot(run.blessings);
            codex.bestRun = {
                depth: Math.max(1, Math.round(Number(depth) || 1)),
                blessings: count,
                resonances: (snap?.resonances || []).map((entry) => entry.name),
            };
        }
        return count;
    }

    startNewGame(classId, overwrite = false, slotIndex = null, options = {}) {
        if (this.saveBlocked) return this.toast(this.saveNotice, 'warn', true);
        let slot = Number.isInteger(slotIndex) ? slotIndex : (overwrite ? this.activeSlot : this.firstEmptySlot());
        if (slot < 0) {
            this.toast(`角色槽已满（${this.maxSlots}/${MAX_SLOT_COUNT}），可在余烬商店购买角色槽。`, 'warn');
            return;
        }
        if (slot >= this.maxSlots) {
            this.toast('该角色槽尚未解锁，请在余烬商店购买角色槽。', 'warn');
            return;
        }
        if (this.savedProfiles[slot] && !overwrite) {
            this.toast(`角色槽 ${slot + 1} 已有角色，请选择空槽位。`, 'warn');
            return;
        }
        const profile = createProfile(classId || 'sorceress');
        if (this.sfx) profile.settings.sound = !this.sfx.muted;
        const old = this.savedProfiles[slot];
        const previousSlot = this.activeSlot;
        this.activeSlot = slot;
        this.savedProfiles[slot] = profile;
        // 先提交角色槽，写满时不能丢掉旧角色的检查点或进入无法保存的远征。
        if (!this.saveSlots(true).ok) {
            this.savedProfiles[slot] = old;
            this.activeSlot = previousSlot;
            return;
        }
        this.releaseRunBlessings(this.world.run, 'replace');
        this.clearRunCheckpointForSlot(slot);
        this.world.run = null;
        this.savedProfile = profile;
        this.world.profile = profile;
        this.refreshRunCheckpoint();
        this.world.ui.openPanel = null;
        this.world.ui.cube = [];
        this.world.ui.cubeRecipe = null;
        this.world.ui.campAccess = false;
        this.world.ui.panelReturn = null;
        this.world.ui.shopBuilt = false;
        this.world.ui.shopStock = [];
        this.world.ui.blessingDraft = null;
        this.world.ui.blessingPanel = false;
        this.refreshSlotMeta();
        if (this.isAutoCloudUploadEnabled()) void this.uploadCloudProfile('auto');
        this.applyPaidWallet(this.world.ui.paid.wallet);
        if (options.direct === true) {
            // 职业试玩/职业卡直达：新角色不再进营地，选择初始祝福后直接进入第 1 层。
            this.state.setState('playing');
            this.enterDungeon(1, { draft: true });
            this.toast(`${getClass(profile.classId).name}已就位：选择初始祝福后直接进入第 1 层。`, 'good');
        } else {
            // 调试/旧入口保持原有营地流程。
            this.enterCamp('new');
            this.toast(`${getClass(profile.classId).name}进入角色槽 ${slot + 1}，抵达灰烬营地。`, 'good');
        }
        this.emitTest('game:started', this.snapshot());
    }

    continueGame(slotIndex = null) {
        if (this.saveBlocked) return this.toast(this.saveNotice, 'warn', true);
        let slot = Number.isInteger(slotIndex) ? slotIndex : this.activeSlot;
        if (!this.savedProfiles[slot]) {
            slot = this.savedProfiles.findIndex(Boolean);
        }
        if (slot < 0) {
            this.toast('没有可继续的角色存档。', 'warn');
            return;
        }
        if (slot >= this.maxSlots) {
            this.toast('该角色槽尚未解锁，请在余烬商店购买角色槽。', 'warn');
            return;
        }
        const profile = this.savedProfiles[slot];
        if (!profile) {
            this.toast('该角色槽为空，请选择职业创建角色。', 'warn');
            return;
        }
        this.activeSlot = slot;
        this.savedProfile = profile;
        this.world.profile = profile;
        this.world.ui.openPanel = null;
        this.world.ui.campAccess = false;
        this.world.ui.panelReturn = null;
        this.world.ui.blessingDraft = null;
        this.world.ui.blessingPanel = false;
        // 有层间检查点时保留“可继续”标记；没有检查点才按旧的远征中断处理。
        const checkpoint = loadRunCheckpointSummary(slot);
        if (checkpoint) {
            if (!profile.runGuard?.active) {
                profile.runGuard = {
                    active: true, depth: checkpoint.depth, startedAt: Date.now(), seed: 0,
                    blessings: checkpoint.blessingCount || 0,
                };
            }
            this.toast(`检测到第 ${checkpoint.depth} 层未完成远征，可在营地远征页继续。`, 'good', true);
        } else if (profile.runGuard?.active) {
            const interruptedDepth = profile.runGuard.depth || 0;
            this.clearRunGuard(profile);
            this.toast(`上次第 ${interruptedDepth || '?'} 层远征已中断，祝福已消散。`, 'warn', true);
        }
        this.releaseRunBlessings(this.world.run, 'replace');
        this.world.run = null;
        this.world.runCheckpoint = checkpoint;
        this.persistNow(true);
        // S04：继续游戏先回到可行走营地，由远征门决定新远征或恢复挂起远征。
        this.enterCamp('continue');
        this.refreshRunCheckpoint();
        this.applyPaidWallet(this.world.ui.paid.wallet);
        this.toast(`继续角色槽 ${slot + 1}：已抵达灰烬营地。`, 'good');
        this.emitTest('game:started', this.snapshot());
    }

    selectSlot(slotIndex) {
        if (this.saveBlocked || this.world.profile) return;
        const slot = Number.isInteger(slotIndex) ? slotIndex : -1;
        if (slot < 0 || slot >= MAX_SLOT_COUNT) return;
        if (slot >= this.maxSlots) {
            this.toast(`角色槽 ${slot + 1} 尚未解锁，可在余烬商店购买。`, 'warn');
            return;
        }
        this.activeSlot = slot;
        this.refreshSlotMeta();
        this.refreshRunCheckpoint();
        this.notify();
    }

    deleteSlot(slotIndex) {
        const slot = Number.isInteger(slotIndex) ? slotIndex : -1;
        if (slot < 0 || slot >= MAX_SLOT_COUNT) return;
        if (this.world.profile || this.world.run || this.saveBlocked) {
            this.toast('请先返回主菜单，再删除角色槽。', 'warn');
            return;
        }
        if (!this.savedProfiles[slot]) {
            this.toast('该角色槽已经为空。', 'info');
            return;
        }
        const previous = this.savedProfiles[slot];
        const previousSlot = this.activeSlot;
        this.savedProfiles[slot] = null;
        if (this.activeSlot === slot) {
            const next = this.savedProfiles.findIndex(Boolean);
            this.activeSlot = next >= 0 ? next : 0;
        }
        if (!this.saveSlots(true).ok) {
            this.savedProfiles[slot] = previous;
            this.activeSlot = previousSlot;
            return;
        }
        this.clearRunCheckpointForSlot(slot);
        this.refreshSlotMeta();
        this.refreshRunCheckpoint();
        this.syncCloudAfterLocalDelete();
        this.notify();
        this.toast(`角色槽 ${slot + 1} 已清空。`, 'warn');
    }

    resetSave() {
        // 已确认清空也保留带时间戳的空槽记录：旧前缀、兼容别名或较早云档不能复活旧角色。
        const savedAt = Date.now();
        const slots = emptySlots();
        const result = saveJson(SAVE_SLOTS_KEY, buildSlotsSaveSnapshot({
            activeSlot: 0, savedProfiles: slots, sharedStash: [], savedAt,
        }));
        if (!result.ok) return this.reportStorageFailure(result.reason);
        this.endRunQuests('leave');
        this.releaseRunBlessings(this.world.run, 'reset');
        clearAllRunCheckpoints();
        this.world.runCheckpoint = null;
        const cleared = [SAVE_KEY, MIGRATION_BACKUP, CLOUD_BACKUP].map(removeSave);
        this.recovery = null;
        this.saveBlocked = false;
        this.saveDirty = false;
        this.localSavedAt = savedAt;
        this.saveNotice = cleared.every(entry => entry.ok) ? '' : '旧版兼容副本或备份清理失败';
        Object.assign(this.world.meta, { saveBlocked: false, saveNotice: this.saveNotice, saveError: '' });
        this.savedProfiles = slots;
        this.sharedStash = [];
        this.activeSlot = 0;
        this.savedProfile = null;
        this.world.profile = null;
        this.world.run = null;
        this.world.camp = null;
        this.world.area = 'menu';
        this.world.screen = 'menu';
        this.world.ui.openPanel = null;
        this.world.ui.panelReturn = null;
        this.world.ui.campAccess = false;
        this.world.ui.cube = [];
        this.world.ui.blessingDraft = null;
        this.world.ui.blessingPanel = false;
        this.refreshSlotMeta();
        if (!this.state.is('menu')) this.state.setState('menu');
        // 同步带时间戳的空档。
        this.syncCloudAfterLocalDelete();
        this.notify();
        this.toast('全部角色槽已清除。', 'warn');
    }

    toMenu() {
        this.endRunQuests('leave');
        this.releaseRunBlessings(this.world.run, 'menu');
        // 主动返回主菜单视为放弃当前远征；只有刷新/切后台保留检查点。
        this.clearActiveRunCheckpoint();
        this.clearRunGuard();
        this.clearVoice();
        this.flushSave(true);
        this.world.screen = 'menu';
        this.world.area = 'menu';
        this.world.run = null;
        this.world.camp = null;
        this.world.ui.openPanel = null;
        this.world.ui.panelReturn = null;
        this.world.ui.campAccess = false;
        this.world.ui.blessingDraft = null;
        this.world.ui.blessingPanel = false;
        this.world.view.prompt = '';
        this.world.view.canPickup = false;
        this.refreshSlotMeta();
        this.world.profile = null;
        if (!this.state.is('menu')) this.state.setState('menu');
        this.notify();
    }

    enterDungeon(depth, options = {}) {
        if (!this.world.profile) return { ok: false, reason: 'no_profile' };
        const profile = this.world.profile;
        const d = clamp(Math.round(depth || profile.selectedDepth || 1), 1, profile.maxDepth);
        profile.selectedDepth = d;
        const w = this.world;
        // 单程远征：每次出发都是新 run；旧 run 只做任务收尾，其祝福一起消散。
        if (w.run) {
            this.endRunQuests('replace');
            this.releaseRunBlessings(w.run, 'replace');
            w.run = null;
        }
        w.ui.openPanel = null;
        w.ui.panelReturn = null;
        w.ui.campAccess = false;
        w.ui.death = null;
        w.view.prompt = '';
        w.view.canPickup = false;
        // 玩家入口先进行初始祝福选择；测试/脚本入口保持直接开局，避免旧夹具依赖失效。
        if (options.draft !== true) {
            this.startRun(profile, d);
            w.screen = 'playing';
            this.state.setState('playing');
            const affix = this.world.run?.challenge;
            this.toast(affix ? `进入第 ${d} 层 · ${affix.name}：${affix.desc}` : `进入第 ${d} 层。`, affix ? 'warn' : 'good');
            this.emitTest('game:started', this.snapshot());
            return { ok: true, depth: d, draft: false };
        }
        const draft = this.openBlessingDraft({ source: 'camp', depth: d });
        return { ok: draft.ok === true, depth: d, draft: true };
    }

    /**
     * 恢复挂起远征：只切换区域/屏幕并重算属性，不调用 startRun。
     * 地图、怪物、掉落、任务进度、run.clockMs 与冷却全部保留；
     * HP/MP 只按新装备上限 clamp，不免费回满。
     */
    resumeRun() {
        // 旧版本允许“回营再回来”；单程远征明确移除该入口。
        // 保留函数只返回拒绝，避免旧 UI/快捷键仍恢复上一场战斗。
        this.toast('远征中无法返回营地，倒下后方可回归。', 'warn');
        return {
            ok: false,
            reason: 'camp_return_removed',
            depth: this.world.run?.depth || 0,
        };
    }

    /**
     * 进入独立营地：不销毁 run（地牢逃逸时），不推进 run.clockMs。
     * source: new|continue|death|travel|panel
     */
    enterCamp(source = 'travel') {
        const w = this.world;
        const profile = w.profile;
        if (!profile) return { ok: false, reason: 'no_profile' };
        // 平台/死亡把屏幕交还给可行走营地；任何动画面板都不再拦截移动。
        if (w.run) this.quests.cancelChannels(w.run, 'camp');
        w.area = 'camp';
        w.screen = 'camp';
        this.sfx?.resetShopVoiceForCamp?.();
        w.ui.openPanel = null;
        w.ui.panelReturn = null;
        w.ui.campAccess = false;
        w.view.prompt = '';
        w.view.canPickup = false;
        w.view.skillAim = null;
        w.view.damageFlash = 0;
        w.view.shake = 0;
        this.ensureCamp(source);
        this.state.setState('playing');
        // 宝石合成依赖营地仓库：首次进营地立即接上该步骤，不在地牢里硬切区域。
        this.tutorial?.onEnterCamp?.(source);
        this.emitTest('game.campEntered', {
            source,
            x: Math.round(w.camp.player.x),
            y: Math.round(w.camp.player.y),
            runId: w.run?.runId || '',
            depth: w.run?.depth || 0,
            suspended: !!w.run,
        });
        this.notify();
        return { ok: true, source, suspended: !!w.run };
    }

    /** 营地地图/角色只在首次进入或换档时重建；固定布局不随机。 */
    ensureCamp(source = 'travel') {
        const w = this.world;
        let camp = w.camp;
        if (!camp || !camp.map || camp.map.width !== CAMP_W || camp.map.height !== CAMP_H) {
            const map = createCampMap();
            camp = {
                map,
                player: {
                    x: map.spawn.x,
                    y: map.spawn.y,
                    radius: TUNING.camp.playerRadius,
                    facing: { ...map.spawn.facing },
                    moveDir: { ...map.spawn.facing },
                },
                camera: { x: map.spawn.x, y: map.spawn.y },
                nearStation: '',
                time: 0,
                source,
            };
            w.camp = camp;
        }
        const spawnSource = (source === 'travel' || source === 'panel') ? 'gate' : 'new';
        const spawn = campSpawnPoint(camp.map, spawnSource);
        camp.player.x = spawn.x;
        camp.player.y = spawn.y;
        camp.player.facing = { ...spawn.facing };
        camp.player.moveDir = { ...spawn.facing };
        camp.player.radius = TUNING.camp.playerRadius;
        camp.camera.x = spawn.x;
        camp.camera.y = spawn.y;
        camp.nearStation = '';
        camp.source = source;
        camp.loaded = true;
        return camp;
    }

    /** 预览/自测只读投影；不写任务或奖励。 */
    campViewSnapshot() {
        const camp = this.world.camp;
        if (!camp) return null;
        return campSnapshot(camp.map, camp.player);
    }

    canCampAct() {
        return this.world.area === 'camp' && this.world.screen === 'camp'
            && !!this.world.profile && !!this.world.camp
            && this.state.is('playing') && !this.world.ui.openPanel
            && !isLoadingBlocking()
            && !(typeof window !== 'undefined' && window.innerHeight > window.innerWidth + 8)
            && !(typeof document !== 'undefined' && document.hidden);
    }

    /**
     * 营地和平更新：只移动角色/相机与显示提示；不运行怪物 AI、投射物、
     * 冷却、刷新或任何 run.clockMs 推进。
     */
    updateCamp(deltaMs) {
        const w = this.world;
        const camp = w.camp;
        const dt = Math.min(Math.max(deltaMs || 16, 0), 60);
        if (!camp) return;
        camp.time = (camp.time || 0) + dt;
        w.view.time = (w.view.time || 0) + dt;
        w.view.skillAim = null;
        if (!this.canCampAct()) {
            w.view.prompt = '';
            w.view.canPickup = false;
            return;
        }
        const frame = this.input ? this.input.sample() : null;
        const p = camp.player;
        let move = frame?.move || { x: 0, y: 0 };
        if (this.testMove) move = this.testMove;
        if (move.x || move.y) {
            const speed = TUNING.camp.moveSpeed;
            const dtSec = dt / 1000;
            const res = moveCampCircle(camp.map, p.x, p.y, move.x * speed * dtSec, move.y * speed * dtSec, p.radius);
            const dx = res.x - p.x;
            const dy = res.y - p.y;
            if (Math.hypot(dx, dy) > 0.001) {
                p.moveDir = norm(dx, dy);
                p.facing = p.moveDir;
            }
            p.x = res.x;
            p.y = res.y;
        }
        const k = Math.min(1, (dt / 1000) * TUNING.camp.cameraFollow);
        camp.camera.x += (p.x - camp.camera.x) * k;
        camp.camera.y += (p.y - camp.camera.y) * k;
        const near = nearestCampStation(camp.map, p.x, p.y, TUNING.camp.interactRadius);
        camp.nearStation = near?.station?.id || '';
        if (near) {
            w.view.prompt = `按 F 交互：${near.station.label}`;
            w.view.canPickup = true;
        } else {
            w.view.prompt = '';
            w.view.canPickup = false;
        }
        // F、触屏交互按钮共用同一输入动作；营地不处理攻击/技能/药水。
        if (frame?.interact > 0) {
            this.requestCampInteract(near?.station?.id || '');
        }
        this.uiTimer += dt;
        if (this.uiTimer >= UI_INTERVAL) {
            this.uiTimer = 0;
            this.notify();
        }
    }

    /** 营地世界点击：命中站点后才发真实交互；不复活地牢拾取/传送逻辑。 */
    campTapWorld(x, y) {
        const camp = this.world.camp;
        if (!camp || !this.canCampAct()) return { ok: false, reason: 'wrong_area', source: 'worldClick' };
        const station = campStationAtPoint(camp.map, x, y);
        if (!station) return { ok: false, reason: 'no_target', source: 'worldClick' };
        return this.campInteract(station.id);
    }

    /** 统一快捷键/触屏交互入口：营地与地牢分别走自己的候选和守卫。 */
    requestAnyInteract(source = 'keyboard', targetUid = null) {
        if (this.world.area === 'camp') return this.requestCampInteract('', source, targetUid);
        return this.requestInteract(source, targetUid);
    }

    /** 技能键直接回调世界系统，避免动作采样在暂停/营地边界被吞掉。 */
    requestDirectCast(index) {
        try {
            const result = this.castSkill(Number(index) || 0, null, { direct: true });
            return result || { ok: false };
        }
        catch (err) {
            console.error('[world] 直接施法失败', err);
            this.toast('施法时出现错误，请查看控制台', 'warn');
            return { ok: false, reason: 'exception' };
        }
    }

    /** F 键直接回调世界系统，避免依赖 GameControls 动作采样或事件转发。 */
    requestDirectInteract(source = 'keyboard') {
        try {
            const result = this.requestAnyInteract(source);
            if (!result.ok) {
                this.toast(this.interactFailText(result.reason), 'warn');
            }
            return result;
        }
        catch (err) {
            console.error('[world] 直接交互失败', err);
            this.toast('交互时出现错误，请查看控制台', 'warn');
            return { ok: false, reason: 'exception' };
        }
    }

    /** F 快捷键进入营地交互；无站点时不做静默吞键，便于排查近距离未命中。 */
    requestCampInteract(stationId = '', source = 'keyboard', targetUid = null) {
        const camp = this.world.camp;
        if (!camp || this.world.area !== 'camp' || this.world.screen !== 'camp') {
            return { ok: false, reason: 'wrong_area', source: String(source || 'keyboard') };
        }
        const near = nearestCampStation(camp.map, camp.player.x, camp.player.y, TUNING.camp.interactRadius);
        const stationById = stationId ? campStationById(camp.map, stationId) : null;
        const fallback = nearestCampStation(camp.map, camp.player.x, camp.player.y, TUNING.camp.interactRadius + 48);
        const id = stationById?.id || near?.station?.id || fallback?.station?.id || targetUid || '';
        const result = this.campInteract(id);
        if (!result.ok && ['not_found', 'blocked', 'wrong_area', 'no_camp', 'too_far'].includes(result.reason)) {
            this.toast(this.interactFailText(result.reason), 'warn');
        }
        return { ...result, source: String(source || 'keyboard') };
    }

    /**
     * 营地站点交互：五类服务复用现有营地面板业务；远征门返回远征页，
     * 回响碑打开目标页。关闭面板后由 area 决定回到可行走营地。
     */
    campInteract(stationId = '') {
        const w = this.world;
        const camp = w.camp;
        if (!camp) return { ok: false, reason: 'no_camp' };
        if (w.area !== 'camp' || w.screen !== 'camp') return { ok: false, reason: 'wrong_area' };
        if (!this.canCampAct()) return { ok: false, reason: 'blocked' };
        const station = stationId
            ? campStationById(camp.map, stationId)
            : nearestCampStation(camp.map, camp.player.x, camp.player.y, TUNING.camp.interactRadius + 24)?.station || null;
        if (!station) return { ok: false, reason: 'not_found' };
        const distance = Math.hypot(station.x - camp.player.x, station.y - camp.player.y);
        if (distance > TUNING.camp.interactRadius + station.radius + 24) {
            return { ok: false, reason: 'too_far', station: station.id, distance: Math.round(distance) };
        }
        let result = { ok: true, station: station.id, panel: '', tab: '', detail: '' };
        if (station.panel === 'quest') {
            this.openPanel('quest');
            result = { ...result, panel: 'quest', detail: station.label };
        } else if (station.panel === 'camp') {
            this.openCampPanel(station.tab);
            result = { ...result, panel: 'camp', tab: station.tab, detail: station.label };
        } else {
            this.toast(station.detail, 'info');
            result = { ...result, detail: station.detail };
        }
        this.emitTest('game.campInteract', result);
        return result;
    }

    /** 营地服务页：复用现有营地面板与五类业务，只指定初始分页。 */
    openCampPanel(tab = 'expedition') {
        if (this.world.area === 'camp') {
            this.events.emit('ui:campTab', { tab });
        }
        this.openPanel('camp');
        return { ok: this.world.ui.openPanel === 'camp', tab };
    }

    /**
     * 唯一活动区域查询。camp 由真实可行走营地承载；面板打开不改变区域。
     */
    activityContext() {
        const w = this.world;
        if (w.area === 'camp') return 'camp';
        if (w.area === 'dungeon' && w.run && w.screen === 'playing') return 'dungeon';
        return 'none';
    }

    endRunQuests(reason) {
        if (this.world.run) this.quests.onRunEnd(this.world.run, reason);
    }

    /** 教学 done/skipped 后激活当前层主线；不重开层、不补发教学奖励。 */
    onTutorialFinished(step = 'done') {
        const run = this.world.run;
        if (!run || run.quests?.mode !== QUEST_MODE.FULL) return { ok: false, reason: 'not_covered' };
        const result = activateMainQuest(run);
        if (result.ok && result.reason !== 'already') {
            syncQuestObjects(run);
            this.queueVoiceHints();
            const main = findMainTarget(run);
            const side = findSideTarget(run);
            if (main) {
                this.toast(`新目标：${main.title}（按 O 查看）`, 'good', true);
            }
            this.emitTest('game.questMainActive', {
                uid: result.uid,
                side: side?.uid || '',
                step,
                objects: run.interactables.filter((entry) => entry.available).length,
            });
            this.refreshUI();
        }
        return result;
    }

    /** UI/自测只读投影：主线、支线、待领取与开门状态。 */
    questPanelSnapshot() {
        return floorQuestSnapshot(this.world.run, this.world.profile);
    }

    /* ------------------------------------------------------------------ */
    /* S06 余烬之声、回响录、推荐与死亡建议                                */
    /* ------------------------------------------------------------------ */

    /** 把当前状态里尚未提示的关键节点加入队列；seenHints 由展示时写入。 */
    queueVoiceHints() {
        const profile = this.world.profile;
        const run = this.world.run;
        if (!profile?.quest || !run) return 0;
        let added = 0;
        for (const hint of voiceCandidates({ profile, run })) {
            if (!hint?.key) continue;
            if (this.world.ui.voice?.key === hint.key) continue;
            if (this.voiceQueue.some((entry) => entry.key === hint.key)) continue;
            if (this.voiceQueue.length >= QUEST_GUIDE.queueLimit) break;
            this.voiceQueue.push(hint);
            added++;
        }
        return added;
    }

    /**
     * 每 250ms 由可战斗主循环调用：到点隐藏、门禁检查、90 秒节流后展示一条。
     * 提示一旦展示即写入 seenHints，跳过/自动消失都不会重复打扰。
     */
    updateVoice(run = this.world.run) {
        const w = this.world;
        const profile = w.profile;
        if (w.area !== 'dungeon' || !run || !profile?.quest) {
            if (w.ui.voice) this.clearVoice();
            return '';
        }
        const now = Math.round(Number(run.clockMs) || 0);
        if (w.ui.voice && now >= (w.ui.voiceUntil || 0)) {
            w.ui.voice = null;
            w.ui.voiceUntil = 0;
            this.notify();
        }
        if (w.ui.voice) return w.ui.voice.key;
        if (!this.voiceQueue.length) this.queueVoiceHints();
        if (!this.voiceQueue.length) return '';
        if (this.voiceCooldownMs > 0) return '';
        const blocked = voiceBlockedReason({
            world: w,
            run,
            profile,
            state: this.state,
        });
        if (blocked) return blocked;
        const hint = this.voiceQueue.shift();
        if (!profile.quest.seenHints.includes(hint.key)) {
            profile.quest.seenHints.push(hint.key);
            if (profile.quest.seenHints.length > QUEST_LIMITS.seenHintLimit) {
                profile.quest.seenHints = profile.quest.seenHints.slice(-QUEST_LIMITS.seenHintLimit);
            }
            this.queueSave();
            this.flushSave(true);
        }
        w.ui.voice = { key: hint.key, title: hint.title || '余烬之声', text: hint.text || '' };
        w.ui.voiceUntil = now + QUEST_GUIDE.visibleMs;
        this.voiceCooldownMs = QUEST_GUIDE.rateLimitMs;
        this.emitTest('game.voice', { key: hint.key });
        this.notify();
        return hint.key;
    }

    /** 玩家关闭余烬之声：写入持久化 dismissedHints，后续不再自动弹出。 */
    dismissVoice() {
        const w = this.world;
        if (!w.ui.voice) return { ok: false, reason: 'no_voice' };
        const key = w.ui.voice.key;
        const quest = w.profile?.quest;
        if (quest && key) {
            if (!Array.isArray(quest.dismissedHints)) quest.dismissedHints = [];
            if (!quest.dismissedHints.includes(key)) {
                quest.dismissedHints.push(key);
                if (quest.dismissedHints.length > QUEST_LIMITS.seenHintLimit) {
                    quest.dismissedHints = quest.dismissedHints.slice(-QUEST_LIMITS.seenHintLimit);
                }
                this.queueSave();
                this.flushSave(true);
            }
        }
        w.ui.voice = null;
        w.ui.voiceUntil = 0;
        this.notify();
        return { ok: true, key };
    }

    clearVoice() {
        const w = this.world;
        w.ui.voice = null;
        w.ui.voiceUntil = 0;
        this.voiceQueue = [];
        this.voiceTimer = 0;
    }

    /** 回响录分页入口：只读档案，不改任务或奖励。 */
    openCodex(returnPanel = '') {
        const w = this.world;
        if (!w.profile) return { ok: false, reason: 'no_profile', panel: '' };
        const campArea = w.area === 'camp';
        if (!campArea && !(w.run && w.screen === 'playing')) {
            return { ok: false, reason: 'wrong_area', panel: '' };
        }
        w.ui.codexReturn = ['quest', 'camp'].includes(returnPanel) ? returnPanel : '';
        w.ui.codexPage = 0;
        w.ui.codexHistoryPage = 0;
        this.openPanel('codex');
        return { ok: w.ui.openPanel === 'codex', panel: w.ui.openPanel || '', page: 0, returnPanel: w.ui.codexReturn };
    }

    setCodexPage(page) {
        const w = this.world;
        if (w.ui.openPanel !== 'codex') return { ok: false, reason: 'not_open', page: w.ui.codexPage };
        const next = clamp(Math.round(Number(page) || 0), 0, QUEST_CODEX.pages.length - 1);
        w.ui.codexPage = next;
        this.notify();
        return { ok: true, reason: '', page: next };
    }

    codexTurn(dir) {
        const w = this.world;
        if (w.ui.openPanel !== 'codex') return { ok: false, reason: 'not_open', page: w.ui.codexPage };
        const step = Number(dir) < 0 ? -1 : 1;
        if (w.ui.codexPage === 2) {
            const total = w.profile?.quest?.firstClears?.length || 0;
            const size = QUEST_CODEX.historyPageSize;
            const maxPage = Math.max(0, Math.ceil(total / size) - 1);
            w.ui.codexHistoryPage = clamp(w.ui.codexHistoryPage + step, 0, maxPage);
            this.notify();
            return { ok: true, reason: '', page: 2, historyPage: w.ui.codexHistoryPage, maxPage };
        }
        return { ok: false, reason: 'page_has_no_turn', page: w.ui.codexPage };
    }

    closeCodex() {
        const w = this.world;
        if (w.ui.openPanel !== 'codex') return { ok: false, reason: 'not_open', panel: w.ui.openPanel || '' };
        const back = w.ui.codexReturn;
        w.ui.codexReturn = '';
        if (back === 'quest') this.openPanel('quest');
        else this.closePanel();
        return { ok: true, reason: '', panel: w.ui.openPanel || '', area: w.area };
    }

    /** 营地推荐/死亡建议的真实入口；不自动消费、装备或加点。 */
    runGuideAction(payload = {}) {
        const w = this.world;
        if (!w.profile) return { ok: false, reason: 'no_profile', action: '' };
        const rec = recommendNext({ profile: w.profile, run: w.run, area: w.area });
        const action = payload.action || rec.action;
        const panel = payload.panel || rec.panel || '';
        const depth = Math.round(Number(payload.depth) || Number(rec.depth) || 0);
        let result = { ok: false, reason: '', action, area: w.area, panel: w.ui.openPanel || '', depth: w.run?.depth || 0 };
        if (action === 'claim') {
            if (w.area === 'camp') this.openCampPanel('expedition');
            else this.openPanel('quest');
            result = { ...result, ok: !!w.ui.openPanel };
        } else if (action === 'resume') {
            result = { ...result, ...this.resumeRun(), action, area: w.area, panel: w.ui.openPanel || '' };
        } else if (action === 'enter') {
            this.enterDungeon(depth || rec.depth || 1, { draft: true });
            result = {
                ...result,
                ok: w.area === 'dungeon' || !!w.ui.blessingDraft,
                area: w.area,
                depth: w.run?.depth || depth || 0,
            };
        } else if (action === 'panel') {
            this.openPanel(panel || 'character');
            result = { ...result, ok: !!w.ui.openPanel, panel: w.ui.openPanel || '' };
        } else if (action === 'codex') {
            result = { ...result, ...this.openCodex(''), action, panel: w.ui.openPanel || '' };
        } else if (action === 'camp') {
            this.enterCamp('guide');
            result = { ...result, ok: w.area === 'camp', area: w.area };
        }
        this.emitTest('game.guide', { action, panel: w.ui.openPanel || '', area: w.area, depth: w.run?.depth || 0 });
        return result;
    }

    /** 死亡页“立即再来一局”：回营后直接打开同一层初始祝福选择。 */
    retryRunFromDeath() {
        const w = this.world;
        const profile = w.profile;
        const death = w.ui.death;
        if (!profile) return { ok: false, reason: 'no_profile' };
        if (!death && !this.state.is('gameOver')) return { ok: false, reason: 'not_dead' };
        const depth = Math.max(1, Math.round(
            Number(death?.depth) || Number(w.run?.depth) || Number(profile.selectedDepth) || 1,
        ));
        this.reviveToCamp();
        const result = this.enterDungeon(depth, { draft: true });
        const draft = w.ui.blessingDraft;
        this.emitTest('game.deathRetry', {
            depth,
            ok: result.ok === true,
            draft: !!draft,
            source: death?.source || '',
        });
        this.notify();
        return { ok: result.ok === true, depth, draft: !!draft, area: w.area };
    }

    /** 死亡页建议按钮：回营后直接打开建议的真实入口。 */
    runDeathAdvice() {
        const profile = this.world.profile;
        if (!profile) return { ok: false, reason: 'no_profile', action: '' };
        const advice = deathAdvice(profile);
        this.reviveToCamp();
        if (advice.action === 'claim') this.openCampPanel('expedition');
        else if (advice.action === 'skills') this.openPanel('character');
        this.emitTest('game.deathAdvice', { action: advice.action, area: this.world.area, panel: this.world.ui.openPanel || '' });
        return {
            ok: true,
            action: advice.action,
            area: this.world.area,
            panel: this.world.ui.openPanel || '',
        };
    }

    /**
     * 拾烬者经验唯一入口：写档案、提示升级并保存。
     * 通关楼层、击败守门者与图鉴新发现共用这一入口。
     */
    grantEmberXp(amount, source = '') {
        const profile = this.world.profile;
        if (!profile) return { ok: false, reason: 'no_profile' };
        const result = addEmberXp(profile, amount, source);
        if (!result.ok) return result;
        if (result.leveled) this.announceEmberLevel(result.levelAfter, source);
        this.queueSave();
        this.emitTest('game.emberXp', {
            source,
            gained: result.gained,
            xp: profile.ember.xp,
            level: result.levelAfter,
            leveled: result.leveled,
        });
        return result;
    }

    announceEmberLevel(level, source = '') {
        const text = emberModsText(this.world.profile);
        this.toast(`拾烬者等级提升：Lv.${level}${text ? ` · ${text}` : ''}`, 'legend', true);
        this.sfx?.play('levelup');
        this.emitTest('game.emberLevelUp', { level, source });
    }

    /** 周常裂隙：进度统一入口，通关、守门者与图鉴共用。 */
    bumpWeeklyGoal(kind, amount = 1) {
        const profile = this.world.profile;
        if (!profile) return null;
        const result = addWeeklyProgress(profile, kind, amount);
        if (!result) return null;
        if (result.completed && !result.alreadyComplete) {
            this.toast(`周常目标完成：${result.goal.title}，回营地领取奖励。`, 'good');
            this.emitTest('game.weeklyGoalDone', { goalId: result.goal.id });
            this.awardEchoSource('weekly', `${profile.weekly?.cycleStart || 0}:${result.goal.id}`, ECHO_RULES.weekly);
        }
        this.queueSave();
        return result;
    }

    /** 周常奖励：校验进度与重复领取后，发金币与拾烬者经验。 */
    claimWeeklyGoal(goalId) {
        const profile = this.world.profile;
        if (!profile) return { ok: false, reason: 'no_profile' };
        const result = claimWeeklyGoalState(profile, goalId);
        if (!result.ok) {
            const reasons = {
                not_complete: '目标尚未完成。',
                already_claimed: '该目标奖励已领取。',
                unknown_goal: '目标不存在或已刷新。',
            };
            this.toast(reasons[result.reason] || '领取失败。', 'warn');
            return result;
        }
        profile.gold = Math.max(0, Math.round(Number(profile.gold) || 0)) + result.gold;
        diagnostics?.gold('weekly', profile.gold, result.gold);
        this.queueSave();
        this.grantEmberXp(result.xp, 'weekly');
        this.toast(`周常奖励：${result.goal.title} +${result.gold} 金币、+${result.xp} 余烬经验。`, 'legend', true);
        this.refreshUI();
        this.emitTest('game.weeklyClaim', {
            ok: true,
            goalId: result.goal.id,
            gold: result.gold,
            xp: result.xp,
            claimed: (profile.weekly?.claimed || []).length,
        });
        return result;
    }

    /** 事实唯一入口：分配 seq、裁剪载荷，再同步交给任务控制器。 */
    emitQuestFact(type, payload = {}, origin = 'combat') {
        const run = this.world.run;
        if (!run || !run.quests || run.quests.ended) return { accepted: false, reason: 'no_run' };
        const fact = {
            v: 1,
            type,
            runId: run.runId,
            depth: run.depth,
            seq: ++run.quests.facts.seq,
            tMs: Math.round(run.clockMs || 0),
            origin,
            payload: boundFactPayload(payload),
        };
        const result = this.quests.consumeFact(run, fact);
        // 事实消费后立即按步骤派生对象可用性，UI 提示与实际结算读同一对象。
        syncQuestObjects(run);
        // 最后一步交互完成后只经唯一入口提交本层通关；不直接开门或发奖。
        const main = findMainTarget(run);
        if (main && main.state === QUEST_TARGET_STATES.COMPLETED && !run.clearCommitted
            && run.quests.mode === QUEST_MODE.FULL) {
            this.commitFloorClear('main-complete');
        }
        // 奖励账本提交成功后补一条有界事实；它不参与计数，凭据键保证幂等。
        if (result?.rewards?.length) {
            for (const reward of result.rewards) {
                if (!reward.reward) continue;
                this.emitQuestFact(QUEST_FACT_TYPES.REWARD_GRANTED, {
                    receiptKey: reward.receiptKey,
                    kind: reward.kind || 'side',
                    granted: reward.reward?.granted === true,
                    pending: reward.reward?.pendingCount || 0,
                }, 'reward');
            }
        }
        return result;
    }

    /**
     * 唯一通关入口：守卫 → 标记 cleared → 奖励账本 → 首通/余烬 → 解锁 →
     * 开门 → depth.cleared 事实。重复调用/重进已有凭据时不再发奖。
     */
    commitFloorClear(source = 'final-interact') {
        const w = this.world;
        const run = w.run;
        const profile = w.profile;
        if (!run || !profile || !run.quests) return { ok: false, reason: 'no_run' };
        if (run.quests.mode !== QUEST_MODE.FULL) return { ok: false, reason: 'legacy_mode' };
        if (this.activityContext() !== 'dungeon') return { ok: false, reason: 'wrong_area' };
        if (!run.player || run.player.dead || run.player.hp <= 0) return { ok: false, reason: 'dead' };
        const main = findMainTarget(run);
        if (!main || main.state !== QUEST_TARGET_STATES.COMPLETED) {
            return { ok: false, reason: 'main_incomplete' };
        }
        if (run.cleared || run.clearCommitted) return { ok: false, reason: 'already_cleared' };
        run.clearCommitted = true;
        run.cleared = true;
        run.quests.cleared = true;
        const depth = Math.max(1, Math.round(Number(run.depth) || 1));
        const quest = profile.quest;
        const firstClear = !!quest && !quest.firstClears.includes(depth);
        const chapter = chapterForDepth(depth);
        const reward = this.quests.commitMain(run, profile);
        // 挑战层首通额外金币；只在该层词缀存在时发放一次。
        const challengeGold = challengeClearGold(run.challenge, firstClear);
        if (challengeGold > 0) profile.gold = Math.max(0, Math.round(Number(profile.gold) || 0)) + challengeGold;
        if (challengeGold > 0) diagnostics?.gold('challenge_clear', profile.gold, challengeGold);
        if (firstClear && run.challenge) {
            this.awardEchoSource('challenge', `d${depth}`, ECHO_RULES.challenge);
        }
        // 章末层（2/4/6）首通同一次保存提交章节奖励与烬印；不重复发放。
        // 第三/终章（8/9 层）由 S07.3 生成二选一或终章结算，仍走同一凭据链。
        const chapterReward = firstClear && chapter && isChapterEndDepth(depth)
            && !chapterRewardDeferred(chapter)
            ? commitChapterReward(run, profile, this)
            : null;
        const deferredReward = firstClear && chapter && isChapterEndDepth(depth)
            && chapterRewardDeferred(chapter)
            ? commitDeferredChapterReward(run, profile, this)
            : null;
        if (firstClear) {
            quest.firstClears.push(depth);
            quest.firstClears.sort((a, b) => a - b);
            // 回响余烬只在真正首通且本次奖励记账成功时 +1；上限 3。
            if (reward.granted) {
                quest.echo.stacks = Math.min(3, (Number(quest.echo.stacks) || 0) + 1);
            }
        }
        // 无尽里程碑保底：15/20/25/30 及 30 层后每 5 层；档案级去重，入包成功才记账，满包下次补发。
        let milestoneReward = null;
        const milestone = milestoneForDepth(depth);
        if (milestone && !hasMilestoneClaim(profile, depth)) {
            const milestoneIlvl = clamp(depth * TUNING.loot.ilvlDepthFactor + TUNING.loot.bossIlvlBonus, 1, 99);
            const item = rollDropItem(this.rng, { ilvl: milestoneIlvl, rarity: 'rare', mf: 0, tier: 'boss' });
            const placed = item ? addToInventory(profile, item) : { ok: false, reason: 'no_item' };
            if (placed.ok) {
                markMilestoneClaimed(profile, depth);
                const milestoneGold = 200 + depth * 20;
                profile.gold = Math.max(0, Math.round(Number(profile.gold) || 0)) + milestoneGold;
                diagnostics?.gold('milestone', profile.gold, milestoneGold);
                diagnostics?.item('milestone', depth, item, 'milestone');
                milestoneReward = { milestone, itemName: item.name, gold: milestoneGold };
                this.toast(`${milestone.label} 保底：${item.name} +${milestoneGold} 金币`, 'legend', true);
            } else {
                this.toast('背包与仓库已满，里程碑保底将在腾出空间后于下次通关补发。', 'warn');
            }
        }
        const nextDepth = Math.min(TUNING.monster.maxDepth, depth + 1);
        profile.maxDepth = Math.max(profile.maxDepth || 1, nextDepth);
        profile.selectedDepth = Math.min(profile.maxDepth, nextDepth);
        rememberWorldstoneDepth(profile);
        run.exitActive = true;
        // 真实通关结算：把本层用时、本局祝福数与最深层数提交到平台展示榜。
        // 平台不校验单机存档，成绩仅作为展示型排行，不构成可信竞技排名。
        const challengeBlessings = this.recordRunBestBlessings(profile, run, depth);
        if (!this.demoActive && run.challengeClearSubmitted !== true) {
            run.challengeClearSubmitted = true;
            this.queueChallengeSubmission({
                deepest: challengeDeepest(profile),
                clearMs: Math.round(run.clockMs || 0),
                clearDepth: depth,
                blessingCount: challengeBlessings,
                depth,
                classId: profile.classId,
            }, 'floor-clear');
        }
        // 通关后把检查点前移到下一层入口；此时关闭页面，下次可继续下一层。
        this.writeRunCheckpointForDepth(nextDepth, makeSeed(), 'descend');
        let finale = null;
        if (firstClear && depth === 9 && chapter?.id === 5
            && deferredReward && deferredReward.reason !== 'no_reward_spec') {
            finale = {
                depth,
                chapterId: 5,
                firstClear: true,
                title: deferredReward.title || QUEST_TITLE_FINALE,
                endlessUnlocked: deferredReward.endlessUnlocked === true,
                itemName: deferredReward.itemName || '',
                itemRarity: deferredReward.itemRarity || '',
                itemPending: deferredReward.itemPending === true,
                pendingCount: deferredReward.pendingCount || 0,
                receiptKey: deferredReward.receiptKey || 'chapter:c5',
            };
            w.ui.finale = finale;
        }
        this.grantEmberXp(20 + depth * 10, 'floor');
        this.bumpWeeklyGoal('floors');
        this.queueSave();
        const save = this.flushSave(true);
        // 首次获得烬印时排队一条余烬之声；是否展示仍由门禁与节流决定。
        this.queueVoiceHints();
        this.emitQuestFact(QUEST_FACT_TYPES.DEPTH_CLEARED, {
            depth,
            firstClear,
            chapter: chapter?.id || 1,
        }, 'quest');
        const pending = (reward?.pendingCount || 0) + (chapterReward?.pendingCount || 0)
            + (deferredReward?.pendingCount || 0);
        if (firstClear) {
            const gold = (reward?.applied?.gold || 0) + (chapterReward?.applied?.gold || 0);
            const sealText = chapterReward?.sealKey
                ? `，获得${chapter?.sealName || '烬印'}`
                : '';
            const choiceText = deferredReward?.reason === 'choice_pending'
                ? '，章节奖励已进入二选一（按 O 选择）'
                : '';
            const finaleText = finale
                ? `，终章结算：称号「${finale.title}」，无尽回响已解锁`
                : '';
            const deferredText = chapter && isChapterEndDepth(depth) && chapterRewardDeferred(chapter)
                && !choiceText && !finaleText
                ? '，章末回响已封存'
                : '';
            const challengeText = challengeGold > 0 ? `，裂隙奖励 +${challengeGold} 金币` : '';
            this.toast(`第 ${depth} 层通关：+${gold} 金币，回响残片已取回${sealText}${choiceText}${finaleText}${deferredText}${challengeText}${pending ? `，${pending} 项奖励待领取（按 O 查看）` : ''}。`, 'legend', true);
        } else {
            this.toast(`第 ${depth} 层已通关，传送门开启${pending ? `，${pending} 项奖励待领取` : ''}。`, 'good', true);
        }
        this.emitTest('game.floorClear', {
            depth,
            firstClear,
            receiptKey: reward?.receiptKey || '',
            granted: reward?.granted === true,
            pending,
            saveOk: save?.ok !== false,
            exitActive: true,
            deferredReason: deferredReward?.reason || '',
            finale: !!finale,
            source,
        });
        this.refreshUI();
        if (finale) this.openPanel('finale');
        return {
            ok: true,
            depth,
            firstClear,
            reward,
            chapter: chapter ? {
                id: chapter.id,
                name: chapter.name,
                sealKey: chapter.sealKey,
                sealName: chapter.sealName,
                hasSeal: chapterHasSeal(chapter),
                rewardDeferred: chapterRewardDeferred(chapter),
                reward: chapterReward,
                deferredReward,
            } : null,
            save,
            exitActive: true,
            finale,
        };
    }

    /* 奖励账本的 host 端口：只调用现有金币/堆叠/药水/背包入口。 */
    addQuestMaterial(item) {
        const profile = this.world.profile;
        if (!profile) return { ok: false, reason: 'no_profile' };
        const result = addStackMaterial(profile, item);
        return result?.ok
            ? result
            : { ok: false, reason: result?.reason || 'material_failed' };
    }

    addQuestPotion(kind, count) {
        const profile = this.world.profile;
        if (!profile) return { ok: false, reason: 'no_profile' };
        const key = kind === 'mp' ? 'mp' : 'hp';
        const amount = Math.max(1, Math.round(Number(count) || 1));
        const current = Math.max(0, Math.round(Number(profile.potions?.[key]) || 0));
        const cap = TUNING.economy.maxPotions;
        if (current + amount > cap) return { ok: false, reason: 'potions_full', count: 0 };
        profile.potions[key] = current + amount;
        return { ok: true, reason: '', count: amount };
    }

    addQuestItem(item) {
        const profile = this.world.profile;
        if (!profile) return { ok: false, reason: 'no_profile' };
        const result = addToInventory(profile, item);
        return result?.ok
            ? result
            : { ok: false, reason: result?.reason || 'inventory_full' };
    }

    /** 待领取唯一领取入口；成功入包/入堆叠后才移除并保存。 */
    claimQuestPending(pendingId) {
        const profile = this.world.profile;
        if (!profile) return { ok: false, reason: 'no_profile' };
        const entry = (profile.quest?.pending || []).find((item) => item.id === pendingId);
        const label = pendingEntryLabel(entry);
        const result = claimPendingReward(profile, pendingId, this);
        if (result.ok) {
            this.toast(`已领取：${label}`, 'good', true);
        } else {
            const reasons = {
                potions_full: '药水已满，先腾出药水位再领取。',
                inventory_full: '背包与仓库已满，先腾出空间再领取。',
                not_found: '该奖励已被领取或记录不存在。',
            };
            this.toast(reasons[result.reason] || '领取失败，奖励仍保留在待领取。', 'warn');
        }
        this.refreshUI();
        this.emitTest('game.questClaim', {
            ok: result.ok === true,
            reason: result.reason || '',
            pendingId: result.pendingId || '',
            kind: result.kind || '',
            pendingCount: result.pendingCount ?? -1,
            label,
        });
        return result;
    }

    /** S07.3：章节二选一必须由玩家显式选择；失败时保留 pending。 */
    chooseQuestPending(pendingId, optionId) {
        const profile = this.world.profile;
        if (!profile) return { ok: false, reason: 'no_profile' };
        const entry = (profile.quest?.pending || []).find((item) => item.id === pendingId);
        const label = pendingEntryLabel(entry);
        const result = choosePendingReward(profile, pendingId, optionId, this);
        if (result.ok) {
            this.toast(`已选择：${result.optionLabel || label}`, 'legend', true);
        } else {
            const reasons = {
                inventory_full: '背包与仓库已满，先腾出空间再选择。',
                invalid_option: '该选项已失效，请重新打开目标面板。',
                not_found: '该奖励已被处理或记录不存在。',
                wrong_kind: '该奖励不是二选一项目。',
            };
            this.toast(reasons[result.reason] || '选择失败，奖励仍保留在待领取。', 'warn');
        }
        this.refreshUI();
        this.emitTest('game.questClaim', {
            ok: result.ok === true,
            reason: result.reason || '',
            pendingId: result.pendingId || '',
            kind: result.kind || 'choice',
            optionId: result.optionId || '',
            pendingCount: result.pendingCount ?? -1,
            label: result.optionLabel || label,
        });
        return result;
    }

    /** 终章结算：继续深入无尽回响（第 10 层 legacy 轮换）。 */
    finaleContinue() {
        const w = this.world;
        const run = w.run;
        if (!run) return { ok: false, reason: 'no_run' };
        if (w.profile?.quest?.endless?.unlocked !== true) {
            return { ok: false, reason: 'endless_locked' };
        }
        if (run.depth + 1 < QUEST_ENDLESS_UNLOCK_DEPTH) {
            return { ok: false, reason: 'not_finale' };
        }
        w.ui.finale = null;
        this.closePanel();
        const result = this.descend();
        this.emitTest('game.finaleChoice', { action: 'continue', ok: result.ok === true, depth: w.run?.depth || 0 });
        return result;
    }

    /** 终章结算：返回可行走营地，保留已通关远征供玩家决定是否继续。 */
    finaleReturn() {
        const w = this.world;
        w.ui.finale = null;
        this.closePanel();
        const result = this.enterCamp('finale');
        this.emitTest('game.finaleChoice', { action: 'return', ok: result.ok === true, area: w.area });
        return result;
    }

    isTutorialItem(item) {
        const tutorial = this.world.profile?.tutorial;
        if (!item || !tutorial) return false;
        if (item.tutorialId) return true;
        return !!tutorial.ids && Object.values(tutorial.ids).includes(item.id);
    }

    openPanel(panel) {
        if (!panel) return;
        const w = this.world;
        if (w.screen === 'dead') return;
        // 单程远征：地牢内不存在回营面板或恢复入口。
        if (w.area === 'dungeon' && panel === 'camp') {
            this.toast('远征中无法返回营地，倒下后方可回归。', 'warn');
            return;
        }
        const campArea = w.area === 'camp';
        if (!campArea && !(w.run && w.screen === 'playing')) return;
        // 打开面板会中断交互引导，不保留部分进度。
        if (w.run) this.quests.cancelChannels(w.run, 'panel');
        w.ui.openPanel = panel;
        w.ui.panelReturn = campArea ? 'camp' : 'dungeon';
        if (panel === 'camp') {
            w.ui.campAccess = true;
            this.ensureShop();
        }
        if (!this.state.is('paused') && this.state.is('playing')) this.state.setState('paused');
        this.notify();
    }

    closePanel() {
        const w = this.world;
        const panel = w.ui.openPanel;
        if (!panel) return;
        // 回响录关闭（含 Esc）优先返回打开它的目标页，而不是直接回营地/地牢。
        if (panel === 'codex' && w.ui.codexReturn === 'quest') {
            w.ui.codexReturn = '';
            this.openPanel('quest');
            return;
        }
        // 从营地打开的服务页/角色页/目标页关闭后回到可行走营地。
        if (w.area === 'camp' && w.ui.panelReturn === 'camp') {
            w.ui.openPanel = null;
            w.ui.panelReturn = null;
            w.ui.campAccess = false;
            if (this.state.is('paused')) this.state.setState('playing');
            this.notify();
            return;
        }
        // 地牢内：从营地面板打开的背包/角色等仍先返回营地面板。
        if (w.ui.campAccess && panel !== 'camp') {
            w.ui.openPanel = 'camp';
            this.notify();
            return;
        }
        if (panel === 'camp') {
            w.ui.openPanel = null;
            w.ui.campAccess = false;
            w.ui.panelReturn = null;
            if (this.state.is('paused')) this.state.setState('playing');
            this.notify();
            return;
        }
        w.ui.openPanel = null;
        w.ui.panelReturn = null;
        if (this.state.is('paused')) this.state.setState('playing');
        this.notify();
    }

    /** 余烬复燃报价：每局 1 次、仅 1～5 层、消耗当前金币 30%（向上取整，最低 1）。 */
    reviveQuote(run, profile = this.world.profile) {
        const gold = Math.max(0, Math.round(Number(profile?.gold) || 0));
        const cost = Math.max(1, Math.ceil(gold * 0.3));
        let reason = '';
        if (run?.reviveUsed === true) reason = '本局已使用过余烬复燃';
        else if (!run || Math.round(run.depth || 0) > 5) reason = '仅第 1～5 层可用';
        else if (gold < cost) reason = `金币不足（需要 ${cost} 金币）`;
        return {
            cost,
            available: reason === '',
            reason,
            used: run?.reviveUsed === true,
            depth: run?.depth || 0,
            gold,
            hpPct: 50,
            manaPct: 30,
        };
    }

    /** 死亡页“余烬复燃”：扣金币原地复活，继续同一 run，不改变层数/种子/怪物/掉落。 */
    reviveWithGold() {
        const w = this.world;
        const run = w.run;
        const profile = w.profile;
        if (!run || !profile || !w.ui.death) return { ok: false, reason: 'no_death' };
        const quote = this.reviveQuote(run, profile);
        if (!quote.available) {
            this.toast(quote.reason || '余烬复燃不可用', 'warn');
            return { ok: false, reason: 'unavailable', message: quote.reason || '' };
        }
        profile.gold = Math.max(0, profile.gold - quote.cost);
        diagnostics?.gold('revive', profile.gold, -quote.cost);
        run.reviveUsed = true;
        // 复活不重写检查点，也不能借此刷新本层；只有正常进入下一层才生成新检查点。
        run.checkpointSpent = true;
        const p = run.player;
        const maxLife = Math.max(1, Number(run.stats?.maxLife) || 1);
        const maxMana = Math.max(1, Number(run.stats?.maxMana) || 1);
        p.dead = false;
        p.hp = Math.max(1, Math.ceil(maxLife * 0.5));
        p.mana = Math.max(0, Math.floor(maxMana * 0.3));
        p.invuln = Math.max(Number(p.invuln) || 0, 2500);
        p.attackCd = 0;
        p.skillCd = {};
        p.potionCd = 0;
        p.hurt = 0;
        p.facingLockUntil = 0;
        p.rootUntil = 0;
        p.slowUntil = 0;
        p.slowAmount = 0;
        // 死亡流程会结束任务通道并清空交互物；原地余烬复活必须重建本层任务与可交互对象。
        this.endRunQuests('revive');
        this.quests.beginRun(run);
        this.spawnFloorQuest(run, { profile });
        this.spawnBlessingShrines(run);
        // 复活后按新地牢重新生成机关；与开局同一套投放规则。
        run.traps = spawnTraps(run, {
            tutorialActive: this.tutorial.active,
            lowPower: this.lowPower,
            interactables: run.interactables,
        });
        this.spawnSecretReward(run);
        spawnFloorEvent(this, run);
        syncQuestObjects(run);
        this.quests.cancelChannels(run, 'revive');
        run.lastRevive = {
            depth: run.depth, cost: quote.cost, goldAfter: profile.gold,
            hp: p.hp, maxLife, mana: p.mana, maxMana,
        };
        w.ui.death = null;
        w.ui.openPanel = null;
        w.ui.blessingDraft = null;
        w.ui.blessingPanel = false;
        w.area = 'dungeon';
        w.screen = 'playing';
        w.view.prompt = '';
        w.view.canPickup = false;
        w.view.damageFlash = 0;
        w.view.shake = 0;
        this.state.setState('playing');
        this.queueSave();
        this.flushSave(true);
        this.emitTest('game.reviveGold', {
            depth: run.depth, cost: quote.cost, gold: profile.gold,
            hp: p.hp, maxLife, mana: p.mana, maxMana,
        });
        this.sfx?.play('legend');
        this.toast(`余烬复燃：消耗 ${quote.cost} 金币，恢复 50% 生命与 30% 法力。`, 'legend', true);
        this.refreshUI();
        return {
            ok: true, cost: quote.cost, gold: profile.gold, depth: run.depth,
            hp: p.hp, maxLife, mana: p.mana, maxMana,
        };
    }

    reviveToCamp() {
        const profile = this.world.profile;
        if (!profile) return;
        // 死亡已在 playerDeath 中结束任务与结算 10% 金币；这里保持幂等。
        this.endRunQuests('death');
        this.releaseRunBlessings(this.world.run, 'death');
        this.clearActiveRunCheckpoint();
        this.clearRunGuard(profile);
        this.world.ui.blessingDraft = null;
        this.world.ui.blessingPanel = false;
        this.world.run = null;
        this.world.ui.death = null;
        this.enterCamp('death');
        this.ensureShop();
        this.toast('回到灰烬营地。装备、仓库与已解锁深度均已保留。', 'good', true);
        this.notify();
    }

    ensureShop() {
        if (this.world.ui.shopBuilt && this.world.ui.shopStock.length) return;
        const profile = this.world.profile;
        if (!profile) return;
        const stock = [];
        const level = profile.level;
        const cfg = TUNING.economy;
        for (let i = 0; i < cfg.shopItemCount; i++) {
            const ilvl = clamp(level + cfg.shopIlvlOffset + i * cfg.shopIlvlStep, 1, cfg.shopIlvlMax);
            const rarity = this.rng.chance(cfg.shopRareChance) ? 'rare' : 'magic';
            const item = rollDropItem(this.rng, { ilvl, rarity, mf: 0, tier: 'normal' });
            item.price = Math.max(cfg.shopMinPrice, Math.round((item.value || 100) * cfg.shopPriceMultiplier));
            stock.push(item);
        }
        this.world.ui.shopStock = stock;
        this.world.ui.shopBuilt = true;
    }

    setDepth(depth) {
        const profile = this.world.profile;
        if (!profile) return;
        profile.selectedDepth = clamp(Math.round(depth || 1), 1, profile.maxDepth);
        this.queueSave();
        this.refreshUI();
    }

    /* ------------------------------------------------------------------ */
    /* 回响祝福：选择草稿 / 构筑面板 / 神殿                               */
    /* ------------------------------------------------------------------ */

    /** 圣骑被动：每层（下楼起）自动弹出一次祝福祭坛，选 1 个、不可替换、不占广告次数。 */
    maybeGrantPaladinAutoBlessing(run, options = {}) {
        const profile = this.world.profile;
        if (!profile || profile.classId !== 'paladin') return;
        if (options.resume === true) return; // 检查点恢复不补弹
        if (!options.continuous && run.depth <= 1) return; // 开局首层沿用全员初始祝福
        if (run.paladinBlessingDepth === run.depth) return; // 本层已发放
        run.paladinBlessingDepth = run.depth;
        this.openBlessingDraft({ source: 'paladin', depth: run.depth });
    }

    openBlessingDraft({ source = 'camp', depth = 1, shrineUid = '' } = {}) {        const w = this.world;
        const profile = w.profile;
        if (!profile) return { ok: false, reason: 'no_profile' };
        if (w.ui.blessingDraft) return { ok: false, reason: 'draft_open' };
        const cfg = blessingConfig();
        const d = Math.max(1, Math.round(Number(depth) || 1));
        const liveSource = source === 'shrine' || source === 'paladin';
        const runtime = liveSource ? w.run?.blessings : null;
        if (liveSource && (!w.run || !runtime)) {
            this.toast('神殿没有回应：当前没有可结算的远征。', 'warn');
            return { ok: false, reason: 'no_run' };
        }
        const rngSeed = makeSeed();
        // 角色首次远征的初始选择保底一张稀有及以上；后续远征恢复正常权重。
        const guaranteeRarity = source === 'camp' && profile.milestones?.firstBlessing !== true ? 'rare' : '';
        const options = runtime
            ? drawBlessingOptions(runtime, { count: cfg.initialChoices, source: 'shrine', depth: d, classId: profile.classId })
            : drawBlessingOptions(null, {
                count: cfg.initialChoices, source: 'camp', depth: d, seed: rngSeed, drawSeq: 1, guaranteeRarity, classId: profile.classId,
            });
        const adUsed = runtime?.stats?.adRerolls || 0;
        const emberProduct = (w.ui.paid?.catalog || []).find((item) => (
            item.kind === 'exchange' && item.code === cfg.extraEmberProduct && item.enabled !== false
        ));
        const emberProductCost = emberProduct
            ? (emberProduct.costs || [])
                .filter((item) => item.kind === 'currency' && item.key === 'ember')
                .reduce((sum, item) => sum + (Number(item.amount) || 0), 0)
            : cfg.extraEmberCost;
        const draft = {
            source: liveSource ? (source === 'paladin' ? 'paladin' : 'shrine') : 'camp',
            shrineUid: String(shrineUid || ''),
            // 圣骑自动祭坛：不可重随、不可替换，也不占广告/余烬额外祝福次数。
            noReroll: source === 'paladin',
            depth: d,
            options,
            selectedId: '',
            extras: [],
            rerollsLeft: blessingRerollTotal(runtime),
            adRerollsLeft: liveSource
                ? Math.max(0, Math.min(cfg.adRerolls, cfg.adRerollsPerRun - adUsed))
                : cfg.adRerolls,
            adRerollsPerRunLeft: Math.max(0, cfg.adRerollsPerRun - adUsed),
            extraAdUsed: false,
            extraEmberUsed: false,
            extraAdLimit: cfg.extraAdPerRun,
            extraEmberLimit: cfg.extraEmberPerRun,
            // 已连接内购但目录没有该兑换项时直接禁用；内购尚未连接时仍允许点击并给出明确原因。
            extraEmberAvailable: !w.ui.paid?.ready || !!emberProduct,
            extraEmberCost: emberProductCost,
            busy: false,
            error: '',
            rngSeed,
            drawSeq: 1,
            guaranteeRarity,
            cfg,
        };
        w.ui.blessingDraft = draft;
        w.ui.blessingPanel = false;
        w.ui.openPanel = null;
        w.ui.panelReturn = null;
        w.ui.campAccess = false;
        w.view.prompt = '';
        w.view.canPickup = false;
        if (this.state.is('playing')) this.state.setState('paused');
        this.emitTest('blessing.draft.opened', { source: draft.source, depth: d, options: options.length });
        this.notify();
        return { ok: true, draft };
    }

    selectBlessingDraft(id) {
        const draft = this.world.ui.blessingDraft;
        if (!draft || draft.busy) return;
        if (!draft.options.some((opt) => opt.uid === id)) return;
        draft.selectedId = id;
        draft.error = '';
        this.notify();
    }

    redrawBlessingDraft(draft) {
        const w = this.world;
        const runtime = draft.source === 'shrine' ? w.run?.blessings : null;
        const previousIds = draft.options
            .map((opt) => opt.id)
            .filter((id) => id && id !== 'fallback');
        draft.drawSeq += 1;
        const classId = w.profile?.classId || '';
        draft.options = runtime
            ? drawBlessingOptions(runtime, {
                count: draft.cfg.initialChoices, source: 'shrine', depth: draft.depth,
                excludeIds: previousIds, classId,
            })
            : drawBlessingOptions(null, {
                count: draft.cfg.initialChoices, source: 'camp', depth: draft.depth,
                seed: draft.rngSeed, drawSeq: draft.drawSeq, excludeIds: previousIds,
                guaranteeRarity: draft.guaranteeRarity || '', classId,
            });
        draft.selectedId = '';
        draft.error = '';
    }

    async rerollBlessingDraft(kind = 'free') {
        const draft = this.world.ui.blessingDraft;
        if (!draft || draft.busy) return { ok: false, reason: 'busy' };
        const runtime = draft.source === 'shrine' ? this.world.run?.blessings : null;
        if (kind === 'ad') {
            if (draft.adRerollsLeft <= 0) {
                this.toast('本次选择没有广告重随次数了', 'warn');
                return { ok: false, reason: 'no_ad_reroll' };
            }
            if (draft.adRerollsPerRunLeft <= 0) {
                this.toast('本局广告重随次数已用完', 'warn');
                return { ok: false, reason: 'run_ad_limit' };
            }
            draft.busy = true;
            draft.error = '';
            this.notify();
            const result = await watchRewardAdOnly({ purpose: 'blessing_reroll' });
            draft.busy = false;
            if (!result.ok) {
                draft.error = result.error || '广告未完成，本次不消耗重随次数';
                this.notify();
                return { ok: false, reason: 'ad_failed', error: draft.error };
            }
            draft.adRerollsLeft -= 1;
            draft.adRerollsPerRunLeft -= 1;
            noteBlessingReroll(runtime, 'ad');
        } else {
            if (draft.rerollsLeft <= 0) {
                this.toast('免费重随次数已用完', 'warn');
                return { ok: false, reason: 'no_free_reroll' };
            }
            draft.rerollsLeft -= 1;
            noteBlessingReroll(runtime, 'free');
        }
        this.redrawBlessingDraft(draft);
        this.emitTest('blessing.draft.reroll', {
            kind, source: draft.source, options: draft.options.map((opt) => opt.id),
        });
        this.notify();
        return { ok: true, draft };
    }

    async extraBlessingDraft(kind = 'ad') {
        const w = this.world;
        const draft = w.ui.blessingDraft;
        const profile = w.profile;
        if (!draft || draft.busy || !profile) return { ok: false, reason: 'busy' };
        if (draft.source !== 'camp') return { ok: false, reason: 'camp_only' };
        if (!draft.selectedId) {
            this.toast('请先选择一份基础祝福，再获取额外祝福', 'info');
            return { ok: false, reason: 'no_selection' };
        }
        if (kind === 'ember' && draft.extraEmberUsed) return { ok: false, reason: 'ember_used' };
        if (kind === 'ad' && draft.extraAdUsed) return { ok: false, reason: 'ad_used' };
        draft.busy = true;
        draft.error = '';
        this.notify();
        try {
            if (kind === 'ember') {
                const cfg = blessingConfig();
                const paid = w.ui.paid || {};
                const product = (paid.catalog || []).find((item) => item.kind === 'exchange' && item.code === cfg.extraEmberProduct);
                if (!product) {
                    draft.error = '服务未配置：暂无可用的余烬额外祝福商品';
                    return { ok: false, reason: 'product_missing', error: draft.error };
                }
                if (!paid.ready) {
                    draft.error = paid.error || '内购服务尚未就绪，请稍后重试';
                    return { ok: false, reason: 'paid_not_ready', error: draft.error };
                }
                const cost = (product.costs || [])
                    .filter((item) => item.kind === 'currency' && item.key === 'ember')
                    .reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
                const balance = walletAmount(paid.wallet, 'currency', 'ember');
                if (balance < cost) {
                    draft.error = `余烬币不足，需要 ${cost}`;
                    return { ok: false, reason: 'balance', error: draft.error };
                }
                const result = await exchangeProduct(cfg.extraEmberProduct);
                if (!result.ok) {
                    draft.error = result.error || '兑换状态待确认，请刷新资产后再试';
                    return { ok: false, reason: 'exchange_failed', error: draft.error };
                }
                paid.wallet = result.wallet || paid.wallet;
                this.applyPaidWallet(paid.wallet, 'blessing');
            } else {
                if (draft.extraAdLimit <= 0) {
                    draft.error = '当前配置不提供广告额外祝福';
                    return { ok: false, reason: 'ad_disabled', error: draft.error };
                }
                const result = await watchRewardAdOnly({ purpose: 'blessing_extra' });
                if (!result.ok) {
                    draft.error = result.error || '广告未完成，未获得额外祝福';
                    return { ok: false, reason: 'ad_failed', error: draft.error };
                }
            }
            const excludeIds = draft.options.map((opt) => opt.id)
                .concat(draft.extras.map((opt) => opt.id));
            const extra = drawExtraBlessing(null, {
                depth: draft.depth, source: 'camp', seed: makeSeed(), excludeIds, classId: w.profile?.classId || '',
            });
            draft.extras.push(extra);
            if (kind === 'ember') draft.extraEmberUsed = true;
            else draft.extraAdUsed = true;
            noteBlessingExtra(null, kind);
            this.emitTest('blessing.extra', { kind, id: extra.id, name: extra.name });
            this.notify();
            return { ok: true, option: extra, draft };
        } finally {
            draft.busy = false;
            this.notify();
        }
    }

    confirmBlessingDraft() {
        const w = this.world;
        const draft = w.ui.blessingDraft;
        if (!draft || draft.busy) return { ok: false, reason: 'busy' };
        const selected = draft.options.find((opt) => opt.uid === draft.selectedId) || null;
        if (!selected) {
            draft.error = '请选择一份祝福，或选择跳过';
            this.toast(draft.error, 'warn');
            this.notify();
            return { ok: false, reason: 'no_selection' };
        }
        if (draft.source === 'shrine' || draft.source === 'paladin') {
            const run = w.run;
            const profile = w.profile;
            if (!run || !run.blessings || !profile) {
                this.closeBlessingDraft({ silent: true });
                return { ok: false, reason: 'no_run' };
            }
            const result = acquireBlessing(run.blessings, selected, { source: 'shrine', depth: run.depth });
            if (result.ok) {
                run.blessingNewDiscoveries = (run.blessingNewDiscoveries || 0) + this.recordBlessingDiscovery(profile, result);
                if (result.fallback) {
                    profile.gold += result.gold || 50;
                    diagnostics?.gold('blessing_fallback', profile.gold, result.gold || 50);
                    this.addFloating(run.player.x, run.player.y - 30, `+${result.gold || 50} 金币`, '#f2d45c', 0.8, false, { category: 'gold' });
                }
                markBlessingShrine(run.blessings);
                this.markShrineDone(run, draft.shrineUid);
                this.refreshStats(run);
                this.sfx?.playFx?.('blessing');
                this.toast(result.upgraded ? `祝福升级：${result.name} ${'I'.repeat(result.rank)}` : `获得祝福：${result.name}`, 'legend', true);
                this.saveCurrentRunCheckpoint('blessing');
                this.emitTest(result.upgraded ? 'blessing.upgraded' : 'blessing.acquired', {
                    id: result.id, name: result.name, rank: result.rank, source: 'shrine',
                });
                this.emitTest('blessing.shrine.resolved', { shrineUid: draft.shrineUid, id: result.id });
            } else {
                draft.error = result.reason === 'max_rank' ? '该祝福已满级' : '祝福槽已满，未能获取';
                this.notify();
                return { ok: false, reason: result.reason };
            }
            w.ui.blessingDraft = null;
            w.ui.blessingPanel = false;
            if (this.state.is('paused')) this.state.setState('playing');
            this.notify();
            return { ok: true, source: 'shrine', result };
        }

        // 营地初始选择：所选 + 额外祝福一起进入新远征。
        const initial = [selected, ...draft.extras];
        const depth = draft.depth;
        w.ui.blessingDraft = null;
        w.ui.blessingPanel = false;
        this.startRun(w.profile, depth, { initialBlessings: initial });
        this.state.setState('playing');
        this.toast(`进入第 ${depth} 层。`, 'good');
        this.emitTest('game.started', this.snapshot());
        this.notify();
        return { ok: true, source: 'camp', depth, count: initial.length };
    }

    skipBlessingDraft() {
        const w = this.world;
        const draft = w.ui.blessingDraft;
        if (!draft || draft.busy) return { ok: false, reason: 'busy' };
        if (draft.source === 'shrine') return this.closeBlessingDraft();
        if (draft.extraAdUsed || draft.extraEmberUsed) {
            this.toast('已获得额外祝福，请进入地牢。', 'warn');
            return { ok: false, reason: 'extra_locked' };
        }
        const depth = draft.depth;
        w.ui.blessingDraft = null;
        w.ui.blessingPanel = false;
        this.startRun(w.profile, depth, { initialBlessings: [] });
        this.state.setState('playing');
        this.toast(`未选择初始祝福，进入第 ${depth} 层。`, 'info');
        this.emitTest('blessing.skipped', { depth });
        this.emitTest('game.started', this.snapshot());
        this.notify();
        return { ok: true, source: 'camp', skipped: true };
    }

    closeBlessingDraft(options = {}) {
        const w = this.world;
        const draft = w.ui.blessingDraft;
        if (!draft) return { ok: false, reason: 'no_draft' };
        if (draft.busy) return { ok: false, reason: 'busy' };
        if (draft.source === 'camp' && (draft.extraAdUsed || draft.extraEmberUsed)) {
            this.toast('已获得额外祝福，请进入地牢。', 'warn');
            return { ok: false, reason: 'extra_locked' };
        }
        w.ui.blessingDraft = null;
        w.ui.blessingPanel = false;
        if (this.state.is('paused')) this.state.setState('playing');
        if (!options.silent) {
            this.emitTest('blessing.draft.closed', { source: draft.source, depth: draft.depth });
        }
        this.notify();
        return { ok: true };
    }

    toggleBlessingPanel(open) {
        const w = this.world;
        if (!w.run) {
            this.toast('当前没有可查看的远征祝福', 'info');
            return { ok: false, reason: 'no_run' };
        }
        if (w.ui.blessingDraft) return { ok: false, reason: 'draft_open' };
        const next = open === undefined ? !w.ui.blessingPanel : open === true;
        w.ui.blessingPanel = next;
        if (next && this.state.is('playing')) this.state.setState('paused');
        if (!next && this.state.is('paused') && !w.ui.openPanel) this.state.setState('playing');
        this.notify();
        return { ok: true, open: next };
    }

    markShrineDone(run, shrineUid) {
        if (!run || !shrineUid) return;
        const target = (run.interactables || []).find((entry) => entry.uid === shrineUid);
        if (!target) return;
        target.state = 'done';
        target.committed = true;
        target.available = false;
        this.effect('pillar', target.x, target.y, '#f2d45c', 1.1, 40);
    }

    /** 每层生成 0～2 座祝福神殿；首层固定一座，作为三分钟内的教学体验。 */
    spawnBlessingShrines(run) {
        if (!run || !run.map || !run.player) return 0;
        const cfg = blessingConfig();
        const rng = run.blessings?.rng || run.rng;
        const extraChance = run.blessings ? blessingQuery(run.blessings, 'meta.shrineChance') / 100 : 0;
        const baseChance = run.depth >= 5 ? cfg.shrineChanceHighDepth : cfg.shrineChance;
        let count = 0;
        if (run.depth === 1 && cfg.shrineFirstFloorGuaranteed) count = 1;
        else if (rng.chance(clamp(baseChance + extraChance, 0, 1))) count = 1;
        if (count > 0 && run.depth >= 5 && rng.chance(cfg.secondShrineChance)) count = 2;
        if (!count) return 0;

        const map = run.map;
        const p = run.player;
        const rooms = reachableRooms(map, p.x, p.y).filter((room) => room !== map.bossRoom && !room.secret);
        const points = rooms.map((room) => openPointInRoom(map, room, 22)).filter(Boolean);
        if (!points.length) points.push({ x: p.x + 96, y: p.y });
        const existing = run.interactables || [];
        let placed = 0;
        for (let i = 0; i < count; i++) {
            let base = points[(i * 5 + 3) % points.length];
            let point = this.findOpenPointNear(map, base.x, base.y, 22, 180) || base;
            // 与主线/支线对象保持距离，避免提示与点击互相抢占。
            for (let attempt = 0; attempt < 5; attempt++) {
                const crowded = existing.some((entry) => entry !== point
                    && Math.hypot(entry.x - point.x, entry.y - point.y) < 96);
                if (!crowded) break;
                const next = this.findOpenPointNear(map, point.x + 120, point.y + 60, 22, 220);
                if (!next) break;
                point = next;
            }
            const uid = `${run.runId}:blessing:d${run.depth}:${i}`;
            const added = addInteractable(run, {
                uid,
                kind: 'blessing_shrine',
                role: QUEST_OBJECT_ROLES.SERVICE,
                priority: 25,
                shrineKind: 'blessing',
                x: point.x,
                y: point.y,
                radius: 22,
                state: 'idle',
                available: true,
                channelMs: 0,
                stepKey: 'blessing',
            });
            if (added.ok) {
                placed++;
                this.effect('spark', point.x, point.y, '#f2d45c', 0.6, 22);
            }
        }
        run.blessingShrines = placed;
        return placed;
    }

    /** 护盾消耗优先级：短 CD 技能护盾先扣，祝福护盾最后。 */
    getShieldTotal(p) {
        let total = 0;
        const sh = p.shields || {};
        for (const k of Object.keys(sh)) total += Math.max(0, sh[k].value || 0);
        return total;
    }

    /**
     * 按来源分层添加护盾：每来源累计上限 = 单次基准量 ×3，被打掉后可补缺；
     * 总额另封顶为最大生命的 250%。返回实际新增护盾值（0 表示被上限拒绝）。
     */
    addShield(run, source, amount) {
        const p = run.player;
        p.shields = p.shields || {};
        const src = p.shields[source] || { value: 0, base: amount };
        src.base = amount;
        const roomSrc = Math.max(0, src.base * 3 - src.value);
        const globalCap = Math.round((run.stats?.maxLife || 1) * 2.5);
        const roomGlobal = Math.max(0, globalCap - this.getShieldTotal(p));
        const added = Math.min(amount, roomSrc, roomGlobal);
        if (added <= 0) return 0;
        src.value += added;
        p.shields[source] = src;
        p.blessingShield = this.getShieldTotal(p);
        return added;
    }

    /** 按优先级从各来源分层吸收伤害，返回已吸收量。 */
    absorbShield(p, absorbed) {
        const sh = p.shields || {};
        let remain = absorbed;
        for (const key of ['skill', 'hurt', 'tick']) {
            if (remain <= 0) break;
            const s = sh[key];
            if (!s || s.value <= 0) continue;
            const cut = Math.min(s.value, remain);
            s.value -= cut;
            remain -= cut;
            if (s.value <= 0) delete sh[key];
        }
        p.shields = sh;
        p.blessingShield = this.getShieldTotal(p);
        return absorbed - remain;
    }

    /** 只在可战斗分支推进祝福计时；面板/加载/竖屏/后台都会冻结。 */
    updateBlessingTicks(run, dtMs) {
        const runtime = run?.blessings;
        if (!runtime) return;
        const p = run.player;
        const procs = tickBlessings(runtime, dtMs, this.time);
        for (const proc of procs) {
            if (proc.effect === 'shield') {
                const amount = Math.max(1, Math.round(run.stats.maxLife * (Number(proc.value) || 0) / 100));
                const added = this.addShield(run, 'tick', amount);
                if (added > 0) {
                    p.blessingShieldUntil = this.time + 15000;
                    this.effect('barrier', p.x, p.y, '#f2d45c', 0.8, 60);
                    this.addFloating(p.x, p.y - 32, `余烬护盾 +${added}`, '#f2d45c', 0.8, false, { category: 'shield' });
                }
            }
        }
        if (this.getShieldTotal(p) > 0 && this.time > (p.blessingShieldUntil || 0)) {
            p.blessingShield = 0;
            p.shields = {};
        }
    }

    toggleSound() {
        const profile = this.world.profile;
        const unlocked = this.sfx?.snapshot?.().unlocked;
        const enabled = !unlocked ? true : profile ? !profile.settings.sound : !!this.sfx?.muted;
        if (profile) {
            profile.settings.sound = enabled;
            this.queueSave();
        }
        this.world.ui.muted = !enabled;
        this.sfx?.setMuted?.(!enabled);
        if (enabled) this.sfx?.ensure?.();
        this.toast(enabled ? '音乐与音效已开启' : '音乐与音效已静音', 'info');
        this.refreshUI();
    }

    /** 切换单类飘字显示；未知类别忽略。 */
    toggleFloating(category) {
        const profile = this.world.profile;
        if (!profile || !category) return;
        const known = FLOATING_CATEGORIES.some((c) => c.id === category);
        if (!known) return;
        const cfg = sanitizeFloatingSettings(profile.settings.floating);
        cfg[category] = cfg[category] === false;
        profile.settings.floating = cfg;
        this.queueSave();
        this.refreshUI();
    }

    /** 一键全开 / 全关所有飘字。 */
    setAllFloating(on) {
        const profile = this.world.profile;
        if (!profile) return;
        const cfg = sanitizeFloatingSettings(profile.settings.floating);
        for (const c of FLOATING_CATEGORIES) cfg[c.id] = !!on;
        profile.settings.floating = cfg;
        this.queueSave();
        this.toast(on ? '已开启全部飘字' : '已关闭全部飘字', 'info');
        this.refreshUI();
    }

    /** 切换自动上传偏好：手动上传不受影响；重新开启时立即补传一次，让开关有即时反馈。 */
    toggleAutoCloudUpload() {
        const profile = this.world?.profile;
        if (!profile) {
            this.toast('请先进入角色再设置自动上传', 'warn');
            return;
        }
        const enabled = profile.settings.autoCloudUpload === false;
        profile.settings.autoCloudUpload = enabled;
        if (enabled) void this.uploadCloudProfile('auto');
        this.queueSave();
        this.toast(enabled ? '已开启自动上传云端存档' : '已关闭自动上传，仍可手动上传', 'info');
        this.refreshUI();
    }

    sortInventory() {
        const profile = this.world.profile;
        if (!profile) return;
        const power = (item) => (RARITIES[item.rarity]?.power || 0) * 100000 + (item.value || 0) + (item.runeword ? 9000 : 0);
        profile.inventory.sort((a, b) => power(b) - power(a));
        this.queueSave();
        this.refreshUI();
    }

    refreshShop() {
        const profile = this.world.profile;
        if (!profile) return;
        const cost = TUNING.economy.shopRefreshCost;
        if (profile.gold < cost) {
            this.toast(`刷新货物需要 ${cost} 金币`, 'warn');
            return;
        }
        profile.gold -= cost;
        diagnostics?.gold('shop_refresh', profile.gold, -cost);
        this.world.ui.shopBuilt = false;
        this.world.ui.shopStock = [];
        this.ensureShop();
        this.toast('商人翻出了新的货物。', 'good');
        this.queueSave();
        this.refreshUI();
    }

    /* ------------------------------------------------------------------ */
    /* 挑战榜：平台排行榜（展示型，不做反作弊承诺）                       */
    /* ------------------------------------------------------------------ */

    challengeLocalSummary() {
        return localChallengeRecords(this.world.profile, this.world.run);
    }

    challengeSnapshot() {
        const lb = this.ensureLeaderboardState();
        const local = this.challengeLocalSummary();
        return {
            ...local,
            supported: lb.supported,
            loading: lb.loading === true,
            loadedAt: lb.loadedAt || 0,
            error: lb.error || '',
            opening: lb.opening || '',
            submitting: lb.submitting === true,
            lastSubmit: lb.lastSubmit || null,
            boards: CHALLENGE_BOARDS.map((board) => {
                const entry = lb.myScores?.[board.id] || null;
                const score = entry?.score || null;
                return {
                    id: board.id,
                    name: board.name,
                    ok: entry?.ok === true,
                    score: score ? score.score : null,
                    scoreDisplay: score?.scoreDisplay || '',
                    rank: score?.rank ?? null,
                    rankDisplay: score?.rankDisplay || '',
                    onLeaderboard: score?.onLeaderboard ?? null,
                    error: entry?.ok === false ? (entry.message || '') : '',
                };
            }),
        };
    }

    /** 读取三个榜单的本人成绩；营地页面打开时按需触发。 */
    async refreshChallengeBoard(force = false) {
        const lb = this.ensureLeaderboardState();
        if (this.demoActive) return { ok: false, reason: 'demo' };
        if (!this.world.profile) return { ok: false, reason: 'no_profile' };
        if (lb.loading) return { ok: false, reason: 'loading' };
        if (!force && lb.loadedAt && Date.now() - lb.loadedAt < 15000) {
            return { ok: true, cached: true, items: lb.myScores };
        }
        lb.loading = true;
        lb.error = '';
        this.refreshUI();
        const result = await loadMyChallengeScores();
        lb.loading = false;
        lb.loadedAt = Date.now();
        lb.myScores = result.items || {};
        lb.supported = result.ok === true;
        lb.error = result.ok ? '' : (result.message || '排行榜暂不可用');
        this.emitTest('challenge.loaded', {
            ok: result.ok === true,
            boards: CHALLENGE_BOARDS.map((board) => board.id),
            error: lb.error,
        });
        this.refreshUI();
        return result;
    }

    /** 串行提交，避免连续结算时最近一次状态被旧请求覆盖。 */
    queueChallengeSubmission(input, reason = '') {
        const task = this.challengeSubmitChain
            .then(() => this.submitChallengeScores(input, reason))
            .catch((error) => ({ ok: false, reason: 'unavailable', message: challengeErrorText(error) }));
        this.challengeSubmitChain = task;
        return task;
    }

    /** 真实结算结果提交入口；失败只记录状态，不阻断游戏流程。 */
    async submitChallengeScores(input = {}, reason = '') {
        const lb = this.ensureLeaderboardState();
        if (this.demoActive) return { ok: false, reason: 'demo', submitted: [] };
        lb.submitting = true;
        this.refreshUI();
        let result;
        try {
            result = await submitPlatformChallengeScores(input || {});
        } catch (error) {
            result = {
                ok: false,
                reason: 'unavailable',
                message: challengeErrorText(error),
                submitted: [],
            };
        }
        lb.submitting = false;
        const boards = Array.isArray(result?.submitted) ? result.submitted.slice() : [];
        if (result?.ok) {
            lb.supported = true;
            lb.lastSubmit = {
                status: 'ok',
                at: Date.now(),
                reason,
                boards,
                message: `已提交 ${boards.length} 项成绩`,
            };
        } else {
            const message = result?.message || '成绩提交失败';
            lb.lastSubmit = {
                status: 'error',
                at: Date.now(),
                reason,
                boards: [],
                code: result?.code || '',
                message,
            };
            // 读取成功后提交失败只影响最近提交状态，不把已显示的榜单成绩改成不可用。
            if (!lb.loadedAt) lb.error = message;
        }
        this.emitTest('challenge.submitted', {
            ok: result?.ok === true,
            reason,
            boards,
            code: result?.code || '',
            message: lb.lastSubmit.message,
        });
        this.refreshUI();
        return result;
    }

    /** 打开平台标准榜单页；游戏内面板保留在背后，关闭后可继续查看。 */
    async openChallengeBoard(boardId) {
        const board = challengeBoard(boardId);
        if (!board) {
            this.toast('未知榜单', 'warn');
            return { ok: false, reason: 'unknown_board' };
        }
        const lb = this.ensureLeaderboardState();
        if (lb.opening) return { ok: false, reason: 'opening' };
        lb.opening = board.id;
        this.refreshUI();
        const result = await openPlatformChallengeBoard(board.id);
        lb.opening = '';
        lb.lastOpen = {
            boardId: board.id,
            ok: result?.ok === true,
            at: Date.now(),
            code: result?.code || '',
            message: result?.message || '',
        };
        if (!result?.ok) {
            const message = result?.message || '排行榜暂不可用';
            lb.error = message;
            this.toast(`排行榜暂不可用：${message}`, 'warn');
        }
        this.emitTest('challenge.boardOpened', {
            ok: result?.ok === true,
            boardId: board.id,
            code: result?.code || '',
            message: result?.message || '',
        });
        this.refreshUI();
        return result;
    }

    /* ------------------------------------------------------------------ */
    /* 余烬币内购与受保护权益                                             */
    /* ------------------------------------------------------------------ */

    async initPayments(reconnect = false) {
        const paid = this.world.ui.paid;
        if (paid.starting || paid.busy || (paid.ready && !reconnect)) return;
        paid.ready = false;
        paid.starting = true;
        this.refreshUI();
        const state = await startPayments(reconnect);
        paid.starting = false;
        paid.ready = state.ready;
        paid.error = state.error || '';
        paid.mock = !!state.mock;
        paid.catalog = Array.isArray(state.catalog) ? state.catalog : [];
        paid.wallet = state.wallet || { revision: 0, items: [] };
        paid.orders = Array.isArray(state.orders) ? state.orders : [];
        paid.pendingOrder = state.pendingOrder || null;
        if (paid.ready) this.applyPaidWallet(paid.wallet, 'connect');
        else diagnostics?.ember(null, 'connect_failed');
        paid.last = state.error ? { status: 'error', message: state.error }
            : { status: 'ready', message: '内购账户、商品和资产已连接' };
        this.refreshUI();
    }

    async initAds(recheck = false) {
        const ads = this.world.ui.ads;
        if (ads.starting || ads.busy || (ads.ready && ads.supported && !recheck)) return;
        ads.starting = true;
        ads.last = null;
        this.refreshUI();
        const state = await startAdRewards(recheck);
        ads.starting = false;
        ads.ready = state.ready;
        ads.error = state.error || '';
        ads.count = state.count;
        ads.limit = state.limit;
        ads.reward = state.reward;
        ads.supported = state.supported;
        ads.mock = state.mock;
        ads.last = { status: state.error ? 'error' : 'ready', message: state.error || '广告组件与奖励账户已连接，可观看广告' };
        this.refreshUI();
    }

    async watchRewardAd() {
        const ads = this.world.ui.ads;
        if (ads.busy || ads.starting) return;
        if (!ads.ready || !ads.supported) {
            await this.initAds();
            if (!ads.ready || !ads.supported) {
                diagnostics?.ad('ember', 'unavailable');
                ads.last = { status: 'error', message: ads.error || '广告尚未就绪，请重新检测' };
                this.refreshUI();
                return;
            }
        }
        if (ads.count >= ads.limit) {
            diagnostics?.ad('ember', 'limit');
            ads.last = { status: 'limit', message: `今日${ads.limit}次广告奖励已用完` };
            this.refreshUI();
            return;
        }
        ads.busy = true;
        ads.last = null;
        this.refreshUI();
        const result = await watchAdAndClaimEmber();
        const state = adRewardState();
        ads.busy = false;
        ads.count = state.count;
        ads.limit = state.limit;
        ads.reward = state.reward;
        ads.mock = state.mock;
        ads.ready = state.ready;
        ads.supported = state.supported;
        ads.error = state.error || '';
        ads.last = state.last;
        if (result.ok) {
            if (result.wallet) {
                this.world.ui.paid.wallet = result.wallet;
                this.applyPaidWallet(result.wallet, 'ad');
            } else {
                await this.refreshPaidWallet();
            }
            ads.last = { status: 'delivered', message: result.warning || `观看广告获得 ${result.reward} 余烬币` };
            this.paidToast(ads.last.message, 'good', true);
            this.emitTest('game:adReward', {
                amount: result.reward,
                count: result.count,
                mocked: !!result.mocked,
            });
        } else if (!result.cancelled && result.error) {
            this.paidToast(result.error, 'warn');
        }
        this.refreshUI();
    }

    async refreshPaidWallet() {
        const paid = this.world.ui.paid;
        if (paid.busy || paid.starting) return;
        if (!paid.ready) {
            await this.initPayments();
            return;
        }
        paid.busy = true;
        this.refreshUI();
        const result = await refreshWallet();
        paid.busy = false;
        if (result.ok) {
            paid.wallet = result.wallet;
            paid.error = '';
            paid.last = { status: 'ready', message: '资产余额已刷新' };
            this.applyPaidWallet(result.wallet, 'refresh');
        } else {
            diagnostics?.ember(null, 'refresh_failed');
            paid.ready = false;
            paid.error = result.error;
            paid.last = { status: 'error', message: result.error };
            this.paidToast(result.error, 'warn');
        }
        this.refreshUI();
    }

    applyPaidWallet(wallet, reason = 'apply') {
        const profile = this.world.profile;
        const paid = this.world.ui.paid;
        paid.wallet = wallet || paid.wallet;
        diagnostics?.ember(walletAmount(paid.wallet, 'currency', 'ember'), reason);
        this.refreshSlotMeta();
        if (!profile) {
            this.refreshUI();
            return;
        }
        const blessing = walletEntitlement(paid.wallet, 'ember_blessing');
        const stash = walletEntitlement(paid.wallet, 'stash_plus');
        const until = blessing.owned
            ? (Number.isFinite(blessing.until) ? blessing.until : Date.now() + 365 * 24 * 3600 * 1000)
            : 0;
        profile.benefits = profile.benefits || { emberBlessingUntil: 0, stashExpanded: false };
        const changed = profile.benefits.emberBlessingUntil !== until
            || profile.benefits.stashExpanded !== stash.owned;
        profile.benefits.emberBlessingUntil = until;
        profile.benefits.stashExpanded = stash.owned;
        if (changed) this.queueSave();
        if (this.world.area === 'dungeon' && this.world.run) this.refreshStats(this.world.run);
        this.refreshUI();
    }

    /** 商店面板内已经有常驻结果行，避免浮层 Toast 遮住商品与余额。 */
    paidToast(text, tone = 'info', big = false) {
        if (this.world.ui.openPanel !== 'camp') this.toast(text, tone, big);
    }

    applyPaidDelivery(result, reason) {
        const paid = this.world.ui.paid;
        paid.pendingOrder = null;
        if (!result.wallet) {
            paid.ready = false;
            paid.error = result.warning;
            paid.last = { status: 'delivered', message: result.warning };
            this.paidToast(result.warning, 'warn');
            return;
        }
        const purchase = reason === 'purchase';
        paid.last = { status: 'delivered', message: purchase ? '购买成功，余烬币已到账' : '订单已到账' };
        this.applyPaidWallet(result.wallet, reason);
        this.paidToast(paid.last.message, purchase ? 'legend' : 'good', true);
    }

    async buyPaid(code) {
        const paid = this.world.ui.paid;
        if (paid.busy || paid.pendingOrder) return;
        if (!paid.ready) {
            this.toast(paid.error || '内购服务尚未就绪，请稍后重试', 'warn');
            return;
        }
        const product = (paid.catalog || []).find((item) => item.code === code && item.kind === 'sku');
        if (!isProductAvailable(product)) {
            paid.last = { status: 'error', message: '该商品已关闭或下架，未发起支付' };
            this.refreshUI();
            return;
        }
        paid.busy = true;
        this.refreshUI();
        const result = await buyProduct(code);
        paid.busy = false;
        if (!result.ok) {
            if (result.pendingOrder) paid.pendingOrder = result.pendingOrder;
            paid.last = { status: 'error', message: result.error || '支付未完成，请勿重复购买' };
            this.paidToast(paid.last.message, 'warn');
            this.refreshUI();
            return;
        }
        if (result.delivered) {
            this.applyPaidDelivery(result, 'purchase');
            this.emitTest('game:bought', { code, delivered: true });
        } else if (result.cancelled) {
            paid.pendingOrder = result.pendingOrder || null;
            paid.last = { status: 'cancelled', message: result.message || '已取消支付' };
            this.paidToast(paid.last.message, 'info');
        } else {
            paid.pendingOrder = result.pendingOrder || result.order?.cpOrderId || paid.pendingOrder;
            paid.last = { status: result.failed ? 'error' : 'pending', message: result.message || '支付结果待确认，可在余烬商店查询到账' };
            this.paidToast(paid.last.message, 'warn');
        }
        this.refreshUI();
    }

    async exchangePaid(code) {
        const paid = this.world.ui.paid;
        if (paid.busy) return;
        if (!paid.ready) {
            this.toast(paid.error || '内购服务尚未就绪，请稍后重试', 'warn');
            return;
        }
        const product = (paid.catalog || []).find((item) => item.code === code && item.kind === 'exchange');
        if (!product) {
            this.toast('兑换项目不存在或已下架', 'warn');
            return;
        }
        if (code === 'stash_expansion' && walletEntitlement(paid.wallet, 'stash_plus').owned) {
            this.toast('仓库扩容已拥有', 'info');
            return;
        }
        if (code === CHARACTER_SLOT_CODE && this.maxSlots >= MAX_SLOT_COUNT) {
            this.toast('角色槽已全部解锁（6/6）', 'info');
            return;
        }
        const cost = (product.costs || [])
            .filter((item) => item.kind === 'currency' && item.key === 'ember')
            .reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
        const balance = walletAmount(paid.wallet, 'currency', 'ember');
        if (balance < cost) {
            this.toast(`余烬币不足，需要 ${cost}`, 'warn');
            return;
        }
        paid.busy = true;
        this.refreshUI();
        const result = await exchangeProduct(code);
        paid.busy = false;
        if (result.ok) {
            paid.wallet = result.wallet || paid.wallet;
            paid.last = {
                status: 'delivered',
                message: code === CHARACTER_SLOT_CODE ? `兑换成功，角色槽已扩充至 ${this.maxSlots + 1} 个` : '兑换成功',
            };
            this.applyPaidWallet(paid.wallet, 'exchange');
            this.paidToast(paid.last.message, 'good', true);
            this.emitTest('game:exchanged', { code, delivered: true });
        } else {
            paid.last = { status: 'error', message: result.error || '兑换状态待确认，请稍后查询' };
            this.paidToast(paid.last.message, 'warn');
        }
        this.refreshUI();
    }

    async buyPaidService(service) {
        const paid = this.world.ui.paid;
        const profile = this.world.profile;
        if (paid.busy || !profile || !service) return;
        if (!paid.ready) {
            this.toast(paid.error || '内购服务尚未就绪，请稍后重试', 'warn');
            return;
        }
        const product = (paid.catalog || []).find((item) => item.kind === 'exchange' && item.code === service.code);
        if (!product) {
            this.toast('服务不存在或已下架', 'warn');
            return;
        }
        const cost = (product.costs || [])
            .filter((item) => item.kind === 'currency' && item.key === 'ember')
            .reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
        const balance = walletAmount(paid.wallet, 'currency', 'ember');
        if (balance < cost) {
            this.toast(`余烬币不足，需要 ${cost}`, 'warn');
            return;
        }

        let prepared = null;
        if (service.kind === 'rune') {
            const item = makeRuneServiceItem(service.code, this.rng);
            if (!item) {
                this.toast('符文服务配置异常', 'warn');
                return;
            }
            // 营地内没有地面可掉：背包与仓库都满时必须在扣费前拒绝，
            // 否则会先扣 30~80 余烬再发放失败，且没有补发路径。
            if (this.world.area !== 'dungeon' && !canStorePaidItem(profile)) {
                this.toast('背包与仓库已满，请先腾出空间', 'warn');
                return;
            }
            prepared = { kind: 'rune', item };
        } else if (service.kind === 'socket') {
            const check = validateSocketService(profile, service.itemId);
            if (!check.ok) {
                this.toast(check.error, 'warn');
                return;
            }
            const count = service.mode === 'max' ? check.max : this.rng.int(1, check.max);
            prepared = { kind: 'socket', item: check.item, count, max: check.max };
        } else if (service.kind === 'craft') {
            if (!canStorePaidItem(profile)) {
                this.toast('背包与仓库已满，请先腾出空间', 'warn');
                return;
            }
            const crafted = craftServiceItem(profile, service.slot, service.baseKey, this.rng);
            if (!crafted.ok) {
                this.toast(crafted.error, 'warn');
                return;
            }
            prepared = { kind: 'craft', ...crafted };
        } else {
            return;
        }

        paid.busy = true;
        this.refreshUI();
        const result = await exchangeProduct(service.code);
        paid.busy = false;
        if (!result.ok) {
            paid.last = { status: 'error', message: result.error || '服务兑换状态待确认，请稍后查询' };
            this.paidToast(paid.last.message, 'warn');
            this.refreshUI();
            return;
        }

        paid.wallet = result.wallet || paid.wallet;
        this.applyPaidWallet(paid.wallet, 'service');
        let applied = null;
        let where = '';
        let applyError = '';
        if (prepared.kind === 'rune' || prepared.kind === 'craft') {
            // 营地内服务产物只进背包/仓库；不把挂起远征当作掉落地面。
            const activeRun = this.world.area === 'dungeon' ? this.world.run : null;
            const granted = grantPaidItem(profile, prepared.item, activeRun);
            if (!granted.ok) applyError = granted.error;
            else where = granted.where;
            applied = { kind: prepared.kind, item: prepared.item };
        } else if (prepared.kind === 'socket') {
            const socketResult = applySocketCount(prepared.item, prepared.count);
            applied = {
                kind: 'socket',
                item: socketResult.item,
                count: socketResult.count,
                max: socketResult.max,
            };
        }

        const resultText = applyError ? applyError : serviceResultText(prepared.kind, applied);
        paid.last = {
            status: 'delivered',
            message: applyError
                ? `服务已扣费，但发放失败：${applyError}`
                : `服务完成：${resultText}`,
        };
        const runeNumber = prepared.kind === 'rune' && applied?.item?.runeKey
            ? (RUNE_INDEX[applied.item.runeKey] ?? -1) + 1
            : 0;
        paid.lastService = {
            kind: prepared.kind,
            code: service.code,
            item: applied?.item?.name || '',
            rarity: applied?.item?.rarity || '',
            number: runeNumber,
            count: prepared.kind === 'socket' ? applied.count : 0,
            max: prepared.kind === 'socket' ? applied.max : 0,
            detail: prepared.kind === 'socket'
                ? `${applied.count}/${applied.max}`
                : (where === 'stack' ? '已计入堆叠库存' : where === 'stash' ? '已放入仓库' : where === 'ground' ? '背包已满，掉在脚边' : '已放入背包'),
            at: Date.now(),
        };
        this.queueSave();
        this.refreshUI();
        this.emitTest('game:service', {
            kind: prepared.kind,
            code: service.code,
            item: paid.lastService.item,
            detail: paid.lastService.detail,
        });
        if (applyError) this.paidToast(paid.last.message, 'warn');
        else this.paidToast(paid.last.message, 'good', true);
    }

    async recoverPaid() {
        const paid = this.world.ui.paid;
        if (paid.busy) return;
        if (!paid.pendingOrder) {
            this.toast('没有待确认订单', 'info');
            return;
        }
        paid.busy = true;
        this.refreshUI();
        const result = await recoverPurchase(paid.pendingOrder);
        paid.busy = false;
        if (!result.ok) {
            paid.last = { status: 'error', message: result.error || '查询原订单失败，请稍后查询，勿重复购买' };
            this.paidToast(paid.last.message, 'warn');
        } else if (result.delivered) {
            this.applyPaidDelivery(result, 'recover');
        } else if (result.cancelled) {
            paid.pendingOrder = null;
            paid.last = { status: 'cancelled', message: result.message };
            this.paidToast(paid.last.message, 'info');
        } else {
            paid.last = { status: 'pending', message: result.message || '订单尚未到账，请稍后再次查询' };
            this.paidToast(paid.last.message, 'warn');
        }
        this.refreshUI();
    }

    /* ------------------------------------------------------------------ */
    /* 新层                                                               */
    /* ------------------------------------------------------------------ */

    startRun(profile, depth, options = {}) {
        // 新建远征也只能进入已解锁深度；旧档 maxDepth 不被回收，但不会被绕过。
        const unlocked = clamp(Math.round(Number(profile?.maxDepth) || 1), 1, TUNING.monster.maxDepth);
        const d = clamp(Math.round(depth || 1), 1, unlocked);
        // 真正开始新远征时才放弃旧检查点；打开初始祝福草稿后取消不应丢掉检查点。
        if (options.resume !== true && options.demo !== true) this.clearActiveRunCheckpoint();
        // 首次远征在这里消耗祝福保底标记；无论选择还是跳过，后续远征都恢复普通权重。
        const milestones = this.openingMilestones(profile);
        if (!options.continuous && milestones && milestones.firstBlessing !== true) {
            milestones.firstBlessing = true;
            this.queueSave();
        }
        // 旧 run 只做任务侧收尾；地图/战斗对象本身随后被新 run 替换。
        if (this.world.run) this.endRunQuests('replace');
        const seed = Number.isFinite(Number(options.seed)) ? (Number(options.seed) >>> 0) : makeSeed();
        const rng = createRng(seed);
        // 任务随机流与地图/掉落/怪物完全分离，任务生成不扰动原掉落序列。
        const runId = `${seed.toString(36)}-${d}-${(++this.runSerial).toString(36)}`;
        const questRngSeed = hashString(`${seed}|quest|v1`);
        const questRng = createRng(questRngSeed);
        const map = generateDungeon(rng, d);
        // 祝福运行时独立于地图随机流；跨层时复用同一个对象，其余新远征重新生成。
        const runtime = options.carry?.blessings && typeof options.carry.blessings === 'object'
            ? options.carry.blessings
            : createBlessingRuntime({ seed: hashString(`${seed}|blessing|v1`), depth: d, classId: profile.classId });
        runtime.depth = d;
        let initialGold = 0;
        let newDiscoveries = 0;
        if (!options.carry && Array.isArray(options.initialBlessings)) {
            for (const option of options.initialBlessings) {
                if (!option) continue;
                const result = acquireBlessing(runtime, option, {
                    source: option.source || 'initial', depth: d,
                });
                if (result.ok && result.fallback) initialGold += result.gold || 50;
                else if (result.ok) newDiscoveries += this.recordBlessingDiscovery(profile, result);
            }
        }
        if (initialGold > 0) profile.gold += initialGold;
        if (initialGold > 0) diagnostics?.gold('initial_blessing_fallback', profile.gold, initialGold);
        const blessingMods = blessingStatMods(runtime);
        // 先汇总装备/套装，再按有效光环等级选择光环并重算一次带光环的属性。
        const baseStats = deriveStats(profile, { buffs: [], blessings: blessingMods });
        const aura = currentAura(profile, baseStats.skillBonus);
        const stats = deriveStats(profile, {
            auraId: aura?.id,
            buffs: [],
            blessings: blessingMods,
        });
        const challenge = challengeForDepth(d, seed);
        applyChallengePlayerMods(stats, challenge);
        // 回响余烬链：新远征按当前层数加 MF；连续下降保留链，非连续入口应用后清空。
        const echoStacks = clamp(Math.round(Number(profile?.quest?.echo?.stacks) || 0), 0, 3);
        const echoBonus = echoStacks * QUEST_LIMITS.echoMfPerStack;
        if (echoBonus) stats.magicFind = Math.max(0, (stats.magicFind || 0) + echoBonus);
        if (!options.continuous && echoStacks > 0 && profile?.quest?.echo) {
            profile.quest.echo.stacks = 0;
        }
        // 层间默认按比例携带生命/法力；最终章/无尽仍由既有流程决定，不做额外回满。
        const cfg = blessingConfig();
        const carryVitals = !!options.carry && cfg.carryVitalsBetweenFloors;
        const hpRatio = carryVitals ? clamp(Number(options.carry.hpRatio), 0, 1) : 1;
        const manaRatio = carryVitals ? clamp(Number(options.carry.manaRatio), 0, 1) : 1;
        const player = {
            x: map.start.x,
            y: map.start.y,
            radius: 13,
            hp: Math.max(1, Math.round(stats.maxLife * (Number.isFinite(hpRatio) ? hpRatio : 1))),
            mana: Math.max(0, Math.round(stats.maxMana * (Number.isFinite(manaRatio) ? manaRatio : 1))),
            facing: { x: 1, y: 0 },
            attackCd: 0,
            skillCd: {},
            buffs: [],
            potionCd: 0,
            whirlwind: null,
            invuln: 0,
            hurt: 0,
            blessingShield: 0,
            blessingShieldUntil: 0,
            shields: {},
            stamina: sprintStaminaMax(stats),
            sprinting: false,
            sprintLocked: false,
            // 狂战灰血濒死：used 每 run 一次；active 灰血进行中；until 灰血截止时刻。
            deathSave: { used: false, active: false, until: 0, fadeUntil: 0 },
            level: profile.level,
        };
        const run = {
            depth: d,
            seed,
            runId,
            rng,
            questRng,
            questRngSeed,
            echoBonus,
            echoStacks,
            clockMs: 0,
            map,
            player,
            startPlayerX: player.x,
            startPlayerY: player.y,
            stats,
            monsters: [],
            // 空房重刷：记录每个普通房间清空/玩家离开的时间戳，供延迟刷新判定。
            roomRespawn: Object.create(null),
            allies: [],
            projectiles: [],
            groundItems: [],
            castPhantoms: [],
            // 交互对象随 run 创建/销毁；刻意与 groundItems 分离，不受 90 件上限淘汰。
            interactables: [],
            effects: [],
            floating: [],
            telegraphs: [],
            bossZones: [],
            traps: [],
            camera: { x: player.x, y: player.y },
            exitActive: false,
            cleared: false,
            clearCommitted: false,
            boss: null,
            bossKilled: false,
            // S07.1：危险支线的 Boss 交战/召唤事件只由真实战斗推进。
            bossEngaged: false,
            bossSummonCount: 0,
            kills: 0,
            goldEarned: 0,
            itemsFound: 0,
            damageDealt: 0,
            damageTaken: 0,
            elapsed: 0,
            startTime: Date.now(),
            lastDamageSource: '',
            lastDamageElement: 'physical',
            lastDamageAction: '',
            runDrops: [],
            blessings: runtime,
            blessingNewDiscoveries: newDiscoveries,
            blessingDeathPreventUsed: false,
            blessingShrines: 0,
            // 狂战击杀成长：本 run 内生命上限累计百分比点，回营/死亡归零。
            bloodbathHpPct: 0,
            // B1b 狂战血怒层：本 run 内叠层与到期时间，不进角色档案。
            rageStacks: 0,
            rageUntil: 0,
            // 圣骑自动祝福：记录上一次已发放祭坛的层，避免同层重复弹出。
            paladinBlessingDepth: options.carry?.paladinBlessingDepth || 0,
            // 余烬复燃：每局只允许一次，状态只随 run 存在，不写角色档案。
            reviveUsed: false,
            lastRevive: null,
            // 随机事件只存在于本层 run；不写角色档案，换层/刷新重新生成。
            event: null,
            challenge,
        };
        // 进入战斗层快照档案分支；检查点恢复时优先沿用检查点内的分支快照，其余回档案。
        if (options.checkpointBranches && typeof options.checkpointBranches === 'object') {
            const cls = getClass(profile.classId);
            run.skillBranches = {};
            for (const skill of cls.skills) {
                run.skillBranches[skill.id] = options.checkpointBranches[skill.id]
                    || profile?.skillBranches?.[skill.id] || DEFAULT_BRANCH_ID;
            }
        } else {
            snapshotBranchesToRun(profile, run);
        }
        this.time = 0;
        this.hitStopUntil = 0;
        this.world.run = run;
        this.world.profile = profile;
        this.world.area = 'dungeon';
        this.world.screen = 'playing';
        this.world.view.shake = 0;
        this.world.view.damageFlash = 0;
        this.world.ui.openPanel = null;
        this.world.ui.panelReturn = null;
        this.world.ui.campAccess = false;
        this.world.ui.cube = [];
        this.world.ui.cubeRecipe = null;
        this.world.ui.death = null;
        this.world.ui.finale = null;
        this.world.ui.blessingDraft = null;
        this.world.ui.blessingPanel = false;
        this.world.view.prompt = '';
        this.world.view.canPickup = false;
        this.world.view.skillAim = null;
        profile.selectedDepth = d;
        this.spawnDungeon(run);
        // 任务骨架在真实生成完成后创建；S05 第 1～6 层为 full，其余层 legacy。
        this.quests.beginRun(run);
        // 章节仪式（火盆/根须/魂灯）+ Boss + 回响残片，以及每层两个支线。
        this.spawnFloorQuest(run, {
            sideTemplates: this.debugSideTemplates || undefined,
            profile,
        });
        // 祝福神殿在任务对象之后生成，复用同一套可达性与交互管线。
        this.spawnBlessingShrines(run);
        // 地牢机关：在任务交互物就位后投放，避让关键格；机关不进存档。
        run.traps = spawnTraps(run, {
            tutorialActive: this.tutorial.active,
            lowPower: this.lowPower,
            interactables: run.interactables,
        });
        this.spawnSecretReward(run);
        // 每层一处可选事件：同样走交互对象管线，玩家可以完全绕开。
        spawnFloorEvent(this, run);
        // 新层/新章节：重新收集尚未提示的关键节点；已提示记录在档案中不会重复。
        this.voiceQueue = [];
        this.queueVoiceHints();
        markVisibility(map, player.x, player.y, stats.revealRadius);
        this.tutorial.onRun(run);
        // run 不持久化；卫兵只用于识别刷新/中断，不提供恢复。
        if (!options.continuous && profile.blessingCodex) {
            profile.blessingCodex.runs = (profile.blessingCodex.runs || 0) + 1;
        }
        this.markRunGuard(run);
        this.queueSave();
        // 层间检查点：首次进入保存本层入口，恢复成功后本层不再生成新检查点。
        run.checkpointSource = options.continuous ? 'descend' : 'expedition';
        if (options.resume === true) {
            run.checkpointSpent = true;
        } else if (options.noCheckpoint !== true) {
            run.checkpointSpent = false;
            this.saveCurrentRunCheckpoint(run.checkpointSource);
        }
        this.maybeGrantPaladinAutoBlessing(run, options);
        this.emitTest('game:runStarted', { depth: d, seed, monsters: run.monsters.length });
        this.emitTest('blessing.floorEnter', {
            depth: d, count: blessingSnapshot(runtime).count, shrine: run.blessingShrines || 0,
        });
        this.notify();
    }

    spawnDungeon(run) {
        const { rng, depth, map } = run;
        for (const entry of map.spawnRooms) {
            const roomIndex = map.rooms.indexOf(entry.room);
            this.spawnRoomPack(run, entry.room, roomIndex);
        }
        // 首次远征：在出生点附近保证一只“入门精英”，让首件蓝装保底有确定的展示场景。
        const opening = this.openingMilestones();
        if (depth === 1 && opening && opening.firstMagicDrop !== true) {
            const candidate = run.monsters
                .filter((m) => !m.isBoss && !m.summonedBy && !m.isElite && !m.isChampion)
                .sort((a, b) => Math.hypot(a.x - map.start.x, a.y - map.start.y)
                    - Math.hypot(b.x - map.start.x, b.y - map.start.y))[0];
            if (candidate) {
                const index = run.monsters.indexOf(candidate);
                const elite = this.createMonster(candidate.template, candidate.x, candidate.y, depth, 'elite', rng);
                // 入门精英只用于首局展示，降低生命与伤害，避免新角色被首只精英直接劝退。
                elite.maxHp = Math.max(1, Math.round(elite.maxHp * 0.7));
                elite.hp = elite.maxHp;
                elite.damage *= 0.8;
                elite.openingElite = true;
                elite.roomIndex = candidate.roomIndex;
                elite.respawnable = candidate.respawnable;
                run.monsters[index] = elite;
            }
        }
        // Boss 房额外小怪：第 1～9 层按章节固定 Boss，第 10 层起保留原轮换。
        const chapterBossKey = bossKeyForDepth(depth);
        const bossDef = (chapterBossKey && BOSS_BY_KEY[chapterBossKey]) || pickBoss(depth);
        const boss = this.createBoss(bossDef, map.boss.x, map.boss.y, depth, rng);
        run.boss = boss;
        run.monsters.push(boss);
        for (let i = 0; i < TUNING.monster.bossMinionCount; i++) {
            const angle = (Math.PI * 2 * i) / 4;
            const template = rng.weighted(MONSTERS.filter((m) => m.minDepth <= depth), (m) => m.weight);
            run.monsters.push(this.createMonster(
                template,
                map.boss.x + Math.cos(angle) * 130,
                map.boss.y + Math.sin(angle) * 130,
                depth,
                i === 0 ? 'champion' : 'normal',
                rng,
                boss.id,
            ));
        }
        // 挑战层词缀：统一强化本层全部怪物（含 Boss），只在本层生效。
        if (run.challenge) {
            for (const m of run.monsters) {
                if (run.challenge.monsterHp) {
                    m.maxHp = Math.max(1, Math.round(m.maxHp * run.challenge.monsterHp));
                    m.hp = m.maxHp;
                }
                if (run.challenge.monsterDamage) m.damage *= run.challenge.monsterDamage;
                if (run.challenge.monsterSpeed) m.speed *= run.challenge.monsterSpeed;
            }
        }
    }

    /** 在目标点附近找一块可走空地；用于火盆/残片的最终兜底。 */
    findOpenPointNear(map, x, y, radius = 14, maxRing = 220) {
        if (isWalkable(map, x, y, radius)) return { x, y };
        for (let ring = 32; ring <= maxRing; ring += 32) {
            for (let i = 0; i < 16; i++) {
                const angle = (i / 16) * Math.PI * 2;
                const px = x + Math.cos(angle) * ring;
                const py = y + Math.sin(angle) * ring;
                if (isWalkable(map, px, py, radius)) return { x: px, y: py };
            }
        }
        return null;
    }

    /**
     * 第 1～9 层：按章节生成 2 座火盆 / 3 处根须 / 3 盏魂灯 / 3 座烬印锚点 /
     * 3 处裂隙尖塔与 Boss 房回响残片，再生成每层支线（首个轻量自动接取）。
     * 对象不进入 groundItems；教学未结束时主线只生成不激活。位置失败时回退出生房空地。
     */
    spawnFloorQuest(run, options = {}) {
        if (!run || !run.map || !run.player) return null;
        const sample = options.sample === true;
        if (run.quests?.mode !== QUEST_MODE.FULL || !isCoveredDepth(run.depth)) return null;
        const map = run.map;
        const player = run.player;
        const ritual = ritualForDepth(run.depth) || {
            objectKind: QUEST_MAIN_D1.brazierKind,
            count: 2,
            stepKey: QUEST_MAIN_D1.brazierStepKey,
        };
        const ritualCount = Math.max(1, Math.round(Number(ritual.count) || 2));
        const radius = QUEST_MAIN_D1.brazierRadius;
        const rooms = reachableRooms(map, player.x, player.y);
        const nonBossRooms = rooms.filter((room) => room !== map.bossRoom && !room.secret);
        const spawnOffsets = [
            [0, -112], [112, 0], [0, 112], [-112, 0],
            [96, -96], [96, 96], [-96, 96], [-96, -96],
            [0, -144], [144, 0], [0, 144], [-144, 0],
            [0, -160], [160, 0], [0, 160], [-160, 0],
        ];
        const points = [];
        // 第一处仪式对象：出生房 96～160px，出生即可见，保证 30 秒内看到进度。
        let first = null;
        for (const [dx, dy] of spawnOffsets) {
            const x = player.x + dx;
            const y = player.y + dy;
            if (isWalkable(map, x, y, radius)
                && hasLineOfSight(map, player.x, player.y, x, y)) {
                first = { x, y };
                break;
            }
        }
        if (!first) {
            first = this.findOpenPointNear(map, player.x, player.y - 96, radius, 140)
                || { x: player.x, y: player.y };
        }
        points.push(first);
        // 其余仪式对象：优先不同可达非 Boss 房间，彼此至少间隔 1 个房间/2 格。
        const orderedRooms = nonBossRooms
            .map((room) => ({
                room,
                point: openPointInRoom(map, room, radius),
                distance: Math.hypot(roomCenter(room).x - first.x, roomCenter(room).y - first.y),
            }))
            .filter((entry) => entry.point)
            .sort((a, b) => a.distance - b.distance);
        const usedRooms = new Set([map.startRoom]);
        for (let i = 1; i < ritualCount; i++) {
            let point = null;
            const candidate = orderedRooms.find((entry) => !usedRooms.has(entry.room));
            if (candidate) {
                usedRooms.add(candidate.room);
                point = this.findOpenPointNear(map, candidate.point.x, candidate.point.y, radius, 120);
            }
            if (!point) {
                const angle = (Math.PI * 2 * i) / ritualCount;
                point = this.findOpenPointNear(
                    map,
                    first.x + Math.cos(angle) * TILE * 3,
                    first.y + Math.sin(angle) * TILE * 3,
                    radius, 260,
                );
            }
            if (!point) point = { x: first.x + i * TILE, y: first.y };
            points.push(point);
        }
        // 最终交互：Boss 房内的回响残片，Boss 死且仪式完成后才可用。
        let fragmentPoint = this.findOpenPointNear(
            map, map.boss.x + 88, map.boss.y + 32, QUEST_MAIN_D1.fragmentRadius, 160,
        );
        if (!fragmentPoint) fragmentPoint = openPointInRoom(map, map.bossRoom, QUEST_MAIN_D1.fragmentRadius);
        if (!fragmentPoint) fragmentPoint = { x: map.boss.x, y: map.boss.y };

        const prefix = `${run.runId}:main:d${run.depth}`;
        const ritualUids = [];
        for (let i = 0; i < ritualCount; i++) {
            const uid = `${prefix}:ritual:${i}`;
            ritualUids.push(uid);
            const added = addInteractable(run, {
                uid,
                kind: ritual.objectKind || QUEST_MAIN_D1.brazierKind,
                role: QUEST_OBJECT_ROLES.MAIN,
                ownerQuestUid: prefix,
                x: points[i].x,
                y: points[i].y,
                radius,
                state: 'idle',
                available: false,
                channelMs: QUEST_INTERACT.defaultChannelMs,
                stepKey: ritual.stepKey || QUEST_MAIN_D1.brazierStepKey,
            });
            if (!added.ok) return null;
        }
        const fragment = `${prefix}:fragment`;
        const fragmentTarget = {
            uid: fragment,
            kind: QUEST_MAIN_D1.fragmentKind,
            role: QUEST_OBJECT_ROLES.MAIN,
            ownerQuestUid: prefix,
            x: fragmentPoint.x,
            y: fragmentPoint.y,
            radius: QUEST_MAIN_D1.fragmentRadius,
            state: 'idle',
            available: false,
            channelMs: QUEST_INTERACT.defaultChannelMs,
            stepKey: QUEST_MAIN_D1.fragmentStepKey,
        };
        if (!addInteractable(run, fragmentTarget).ok) return null;

        const profile = options.profile || this.world.profile;
        const tutorial = profile?.tutorial;
        const tutorialActive = options.tutorialActive !== undefined
            ? options.tutorialActive === true
            : (tutorial?.active === true
                && tutorial.step !== 'done' && tutorial.step !== 'skipped');
        const generatedMonsters = run.monsters.filter((m) => !m.isBoss && !m.summonedBy);
        const monsterSummary = { byKey: {}, byRank: {}, names: {}, affixes: {} };
        for (const monster of generatedMonsters) {
            const key = monster.key || 'unknown';
            monsterSummary.byKey[key] = (monsterSummary.byKey[key] || 0) + 1;
            const rank = monster.isElite ? 'elite' : monster.isChampion ? 'champion' : 'normal';
            monsterSummary.byRank[rank] = (monsterSummary.byRank[rank] || 0) + 1;
            monsterSummary.names[key] = monster.template?.name || monster.name || key;
            // SID15 只从真实生成的高阶怪词缀中选目标；没有合格词缀时不下发。
            for (const mod of monster.eliteMods || []) {
                const modKey = mod?.key || mod?.name || '';
                if (!modKey) continue;
                const bucket = monsterSummary.affixes[modKey]
                    || (monsterSummary.affixes[modKey] = {
                        count: 0,
                        name: mod?.name || modKey,
                        monsterKey: monster.key || '',
                    });
                bucket.count++;
            }
        }
        const result = beginFloorQuest(run, {
            profile,
            ritualUids,
            fragmentUid: fragment,
            spawnedCount: generatedMonsters.length,
            monsterSummary,
            roomSummary: {
                reachable: rooms.length,
                reachableNonBoss: nonBossRooms.length,
                total: map.rooms.length,
            },
            tutorialActive,
            sideTemplates: options.sideTemplates,
            host: this,
        });
        if (result?.sides?.length) {
            for (const side of result.sides) this.placeSideObjects(run, side);
        }
        syncQuestObjects(run);
        if (!sample) {
            const startIndex = map.rooms.indexOf(map.startRoom);
            this.markRoomVisited(run, startIndex, map.startRoom !== map.bossRoom);
        }
        return result;
    }

    /** 支线对象固定生成在可达房间；offered 时不可交互，接取后才由状态派生可用。 */
    placeSideObjects(run, target) {
        if (!run || !target || !Array.isArray(target.placements) || !target.placements.length) return 0;
        const map = run.map;
        const player = run.player;
        const rooms = reachableRooms(map, player.x, player.y)
            .filter((room) => room !== map.bossRoom && !room.secret);
        const points = rooms.map((room) => openPointInRoom(map, room, 16)).filter(Boolean);
        let cursor = Math.max(0, Math.round(Number(target.slot) || 0));
        let placed = 0;
        for (const placement of target.placements) {
            let base = null;
            if (placement.index === 0) {
                base = this.findOpenPointNear(map, player.x + 120, player.y, 16, 220);
            }
            if (!base && points.length) {
                base = points[cursor % points.length];
                cursor++;
            }
            if (!base) base = this.findOpenPointNear(map, player.x, player.y + 96, 16, 260);
            if (!base) continue;
            const shifted = this.findOpenPointNear(
                map,
                base.x + ((placement.index || 0) % 3) * 40,
                base.y + Math.floor((placement.index || 0) / 3) * 40,
                16, 120,
            ) || base;
            const added = addInteractable(run, {
                uid: placement.uid,
                kind: placement.kind || 'side_object',
                role: QUEST_OBJECT_ROLES.SIDE,
                ownerQuestUid: target.uid,
                x: shifted.x,
                y: shifted.y,
                radius: 16,
                state: 'idle',
                available: false,
                channelMs: QUEST_INTERACT.defaultChannelMs,
                stepKey: placement.stepKey || 'side',
            });
            if (added.ok) placed++;
        }
        return placed;
    }

    /** SID06 接取后生成 3 枚回响碎片；碎片走堆叠材料，满背包也能拾取。 */
    spawnQuestShards(run, target) {
        if (!run || !target || target.shardsSpawned) return 0;
        const map = run.map;
        const player = run.player;
        const rooms = reachableRooms(map, player.x, player.y).filter((room) => room !== map.bossRoom);
        const points = rooms.map((room) => openPointInRoom(map, room, 12)).filter(Boolean);
        let count = 0;
        for (let i = 0; i < 3; i++) {
            const base = points[i % Math.max(1, points.length)]
                || this.findOpenPointNear(map, player.x, player.y, 12, 180);
            const spot = base
                ? this.findOpenPointNear(map, base.x + i * 36, base.y + i * 24, 12, 120)
                : null;
            if (!spot) continue;
            const item = rollRune(run.questRng, Math.max(1, run.depth));
            run.groundItems.push({
                id: uid('g'),
                item,
                x: spot.x,
                y: spot.y,
                born: 0,
                color: itemRarityColor(item),
                questSource: 'SID06',
                questPickup: true,
            });
            count++;
        }
        target.shardsSpawned = count > 0;
        return count;
    }

    onSideAccepted(run, target) {
        if (!target) return;
        if (target.templateId === 'SID06') this.spawnQuestShards(run, target);
        // SID09：接取后保证本层有 2 枚可计入的符文来源，优先由真实怪物掉落。
        if (target.templateId === 'SID09') this.grantQuestRunestones(run, target);
        syncQuestObjects(run);
        this.notify();
    }

    /**
     * 危险支线对象交互后的真实副作用：SID10 开箱刷精英+4 小怪，
     * SID12 每摧毁一座图腾刷 2 只。只经既有 createMonster/事实链，不复制 AI。
     */
    onSideInteracted(run, targetUid) {
        const object = (run?.interactables || []).find((entry) => entry.uid === targetUid);
        if (!object || object.role !== QUEST_OBJECT_ROLES.SIDE || !object.ownerQuestUid) return 0;
        const target = (run.quests?.targets || []).find((entry) => entry.uid === object.ownerQuestUid);
        if (!target || target.state !== 'accepted') return 0;
        if (target.templateId === 'SID10' && !target.waveSpawned) {
            const spawned = this.spawnQuestWave(run, {
                x: object.x,
                y: object.y,
                questSource: 'SID10',
                elite: 1,
                normal: 4,
            });
            target.waveSpawned = spawned > 0;
            const killStep = (target.steps || []).find((step) => step.questSource === 'SID10');
            if (killStep && spawned > 0) {
                killStep.required = Math.max(1, spawned);
                killStep.label = `击败宝箱守卫 ${killStep.required} 只`;
            }
            return spawned;
        }
        if (target.templateId === 'SID12') {
            const spawned = this.spawnQuestWave(run, {
                x: object.x,
                y: object.y,
                questSource: 'SID12',
                elite: 0,
                normal: 2,
            });
            target.waveSpawned = true;
            return spawned;
        }
        return 0;
    }

    /** 用真实怪物创建入口生成危险目标波次；带 questSource，只计入对应任务。 */
    spawnQuestWave(run, spec = {}) {
        if (!run || !run.map || !run.player) return 0;
        const pool = MONSTERS.filter((entry) => entry.minDepth <= run.depth);
        if (!pool.length) return 0;
        const rng = run.questRng || run.rng || this.rng;
        const source = String(spec.questSource || 'quest');
        const x0 = Number.isFinite(spec.x) ? spec.x : run.player.x;
        const y0 = Number.isFinite(spec.y) ? spec.y : run.player.y;
        const total = Math.max(1, Math.round(Number(spec.elite) || 0) + Math.max(0, Math.round(Number(spec.normal) || 0)));
        let spawned = 0;
        for (let i = 0; i < total; i++) {
            const angle = (Math.PI * 2 * i) / total + (i % 2 ? 0.35 : 0);
            const radius = 150 + (i % 3) * 36;
            let spot = this.findOpenPointNear(run.map, x0 + Math.cos(angle) * radius, y0 + Math.sin(angle) * radius, 14, 220);
            if (!spot) spot = { x: x0, y: y0 };
            const template = rng.weighted(pool, (entry) => entry.weight || 1);
            const kind = i < (Number(spec.elite) || 0) ? 'elite' : 'normal';
            const monster = this.createMonster(template, spot.x, spot.y, run.depth, kind, rng, null, source);
            monster.aggroed = true;
            monster.attackTimer = Math.max(monster.attackTimer, 1200);
            monster.introTimer = Math.max(Number(monster.introTimer) || 0, 900);
            monster.questWave = true;
            run.monsters.push(monster);
            spawned++;
        }
        return spawned;
    }

    /** 拾取 2 枚符文的保底：标记真实怪物必掉；数量不足时在可达点补地面任务符文。 */
    grantQuestRunestones(run, target) {
        if (!run || !target || target.runesGranted) return 0;
        let marked = 0;
        for (const monster of run.monsters) {
            if (marked >= 2) break;
            if (monster.dead || monster.isBoss || monster.summonedBy || monster.questGuaranteedRune) continue;
            monster.questGuaranteedRune = true;
            marked++;
        }
        let spawned = 0;
        for (let i = marked; i < 2; i++) {
            const spot = this.findOpenPointNear(
                run.map,
                run.player.x + 90 + i * 40,
                run.player.y + 30,
                12, 220,
            );
            if (!spot) continue;
            this.dropQuestRune(run, spot.x, spot.y, 'SID09');
            spawned++;
        }
        target.runesGranted = marked + spawned > 0;
        return marked + spawned;
    }

    /** 任务符文走真实地面拾取与堆叠入口；受 90 件上限保护，不占装备格。 */
    dropQuestRune(run, x, y, questSource = 'SID09', tier = 'quest') {
        if (!run) return null;
        const item = rollRune(run.questRng, Math.max(1, run.depth));
        diagnostics?.item(tier, run.depth, item, 'quest_rune');
        const spot = isWalkable(run.map, x, y, 8) ? { x, y } : { x: run.player.x, y: run.player.y };
        const ground = {
            id: uid('g'),
            item,
            x: spot.x,
            y: spot.y,
            born: 0,
            color: itemRarityColor(item),
            questSource,
            questPickup: true,
        };
        run.groundItems.push(ground);
        return ground;
    }

    /** 密室探索奖励：每间密室中心放一枚可拾取符文；密室不刷怪、不铺普通机关。 */
    spawnSecretReward(run) {
        const map = run.map;
        if (!map || !Array.isArray(map.secretRooms) || !map.secretRooms.length) return;
        const rng = run.questRng || run.rng;
        for (const room of map.secretRooms) {
            const p = { x: (room.cx + 0.5) * TILE, y: (room.cy + 0.5) * TILE };
            if (!isWalkable(map, p.x, p.y, 8)) continue;
            const item = rollRune(rng, Math.max(1, run.depth));
            diagnostics?.item('secret', run.depth, item, 'secret_room');
            run.groundItems.push({
                id: uid('g'),
                item,
                x: p.x,
                y: p.y,
                born: 0,
                color: itemRarityColor(item),
                questSource: 'secret',
                questPickup: true,
            });
        }
    }

    /** 支线完成时的一次性世界效果：地图显形/本层增益/反馈；不发第二份奖励。 */
    applySideCompletion(run, target, profile, reward) {
        if (!target) return;
        if (target.templateId === 'SID03' || target.templateId === 'SID07') {
            this.revealQuestMap(run);
        }
        if (target.templateId === 'SID04') {
            const options = [
                { stat: 'damagePercent', value: 10, name: '伤害' },
                { stat: 'allRes', value: 10, name: '全抗' },
                { stat: 'moveSpeed', value: 8, name: '移速' },
            ];
            const pick = options[Math.floor(run.questRng.next() * options.length) % options.length];
            this.addBuff(run, {
                id: 'side_altar_buff',
                name: `失落祭坛 · ${pick.name}`,
                duration: 3600000,
                mods: [{ stat: pick.stat, value: pick.value }],
                color: '#d5b56b',
            });
        }
        if (target.templateId === 'SID12') {
            // 腐化图腾：本层伤害 +12%、全抗 +10，换层/死亡/回菜单随 run 清除。
            this.addBuff(run, {
                id: 'side_totem_buff',
                name: '腐化图腾 · 回响护持',
                duration: 3600000,
                mods: [
                    { stat: 'damagePercent', value: 12 },
                    { stat: 'allRes', value: 10 },
                ],
                color: '#9ad88a',
            });
        }
        this.toast(`支线完成：${target.title}${reward?.pendingCount ? '，奖励待领取（按 O 查看）' : ''}`, 'good', true);
        this.refreshUI();
    }

    revealQuestMap(run) {
        const map = run?.map;
        if (!map || !map.explored) return;
        for (let i = 0; i < map.tiles.length; i++) {
            if (map.tiles[i] === 1) map.explored[i] = 1;
        }
    }

    /** 房间访问按进入房间边界统计，不使用照亮格数冒充探索。 */
    markRoomVisited(run, roomIndex, nonBoss) {
        const index = Math.round(Number(roomIndex));
        if (!run?.quests || !Number.isFinite(index) || index < 0) return false;
        const stats = run.quests.stats;
        if (!stats || stats.rooms.includes(index)) return false;
        this.emitQuestFact(QUEST_FACT_TYPES.ROOM_VISITED, {
            roomIndex: index,
            nonBoss: nonBoss === true,
        }, 'environment');
        return true;
    }

    updateRoomVisit(run) {
        if (!run || run.quests?.mode !== QUEST_MODE.FULL || !run.map || !run.player) return;
        const map = run.map;
        const tx = Math.floor(run.player.x / TILE);
        const ty = Math.floor(run.player.y / TILE);
        const index = map.rooms.findIndex((room) => (
            tx >= room.x && tx < room.x + room.w && ty >= room.y && ty < room.y + room.h
        ));
        if (index < 0) return;
        this.markRoomVisited(run, index, map.rooms[index] !== map.bossRoom);
    }

    tickSideDeadlines(run) {
        const actions = tickSideQuests(run, this);
        if (actions.length) {
            for (const action of actions) {
                if (action.action === 'replaced') {
                    this.toast('支线依赖异常，已免费替换为同层保底目标。', 'warn');
                } else if (action.action === 'failed') {
                    const reason = action.reason === 'timeout'
                        ? '限时已到'
                        : action.reason === 'boss_summons'
                            ? '守门者已完成 2 次援军召唤'
                            : '本层死亡';
                    this.toast(`危险支线失败：${reason}。只失去本次奖励，不扣金币、不结束远征。`, 'warn', true);
                }
            }
            this.refreshUI();
        }
        return actions;
    }

    acceptQuestSide(uid) {
        const profile = this.world.profile;
        const run = this.world.run;
        if (!profile || !run) return { ok: false, reason: 'no_run' };
        const result = acceptSideQuest(run, uid, profile, this);
        if (result.ok) {
            this.queueSave();
            this.queueVoiceHints();
            const target = (run.quests?.targets || []).find((entry) => entry.uid === uid);
            this.toast(`已接取支线：${target?.title || ''}`, 'good');
            this.emitTest('game.questSide', { action: 'accept', ...result });
            this.refreshUI();
        } else {
            const reason = result.reason === 'max_accepted'
                ? `最多同时接取 ${result.max || 2} 个支线`
                : '当前无法接取该支线';
            this.toast(reason, 'warn');
        }
        return result;
    }

    abandonQuestSide(uid) {
        const run = this.world.run;
        if (!run) return { ok: false, reason: 'no_run' };
        const result = abandonSideQuest(run, uid);
        if (result.ok) {
            this.toast('已放弃支线，可稍后重新接取。', 'info');
            this.emitTest('game.questSide', { action: 'abandon', ...result });
            this.refreshUI();
        }
        return result;
    }

    /**
     * 只读生成样本：用真实地图/怪物/章节/支线生成链构建临时 run，不写入当前世界。
     * 用于至少 100 个种子×层数的可完成性采样；不产生奖励、不保存。
     */
    debugFloorQuestSample(depth, seed) {
        const d = clamp(Math.round(Number(depth) || 1), 1, TUNING.monster.maxDepth);
        const s = Math.max(1, Math.round(Number(seed) || 1));
        const rng = createRng(s);
        const map = generateDungeon(rng, d);
        const questRngSeed = hashString(`${s}|quest|v1`);
        const questRng = createRng(questRngSeed);
        const profile = createProfile('sorceress');
        profile.tutorial = null;
        const stats = deriveStats(profile, { buffs: [] });
        const player = {
            x: map.start.x, y: map.start.y, radius: 13, hp: stats.maxLife, mana: stats.maxMana,
            facing: { x: 1, y: 0 }, attackCd: 0, skillCd: {}, buffs: [], potionCd: 0, smiteMark: null,
            whirlwind: null, invuln: 0, hurt: 0, level: 1,
            stamina: sprintStaminaMax(stats),
            sprinting: false,
            sprintLocked: false,
            deathSave: { used: false, active: false, until: 0, fadeUntil: 0 },
        };
        const run = {
            depth: d,
            seed: s,
            runId: `sample-${d}-${s.toString(36)}`,
            rng,
            questRng,
            questRngSeed,
            clockMs: 0,
            map,
            player,
            startPlayerX: player.x,
            startPlayerY: player.y,
            stats,
            monsters: [],
            // 空房重刷：记录每个普通房间清空/玩家离开的时间戳，供延迟刷新判定。
            roomRespawn: Object.create(null),
            allies: [],
            projectiles: [],
            groundItems: [],
            castPhantoms: [],
            interactables: [],
            effects: [],
            floating: [],
            telegraphs: [],
            bossZones: [],
            traps: [],
            camera: { x: player.x, y: player.y },
            exitActive: false,
            cleared: false,
            clearCommitted: false,
            boss: null,
            bossKilled: false,
            bossEngaged: false,
            bossSummonCount: 0,
            kills: 0,
            goldEarned: 0,
            itemsFound: 0,
            damageDealt: 0,
            damageTaken: 0,
            elapsed: 0,
            startTime: 0,
            lastDamageSource: '',
            lastDamageElement: 'physical',
            lastDamageAction: '',
            runDrops: [],
        };
        this.spawnDungeon(run);
        this.quests.beginRun(run);
        const generated = this.spawnFloorQuest(run, {
            profile,
            tutorialActive: false,
            sample: true,
        });
        const failures = [];
        const main = findMainTarget(run);
        const ritual = ritualForDepth(d);
        if (!main || run.quests.mode !== QUEST_MODE.FULL) {
            failures.push('no_main');
        } else {
            const ritualSteps = (main.steps || []).filter((step) => step.group === 'ritual');
            const expected = ritual?.count || 2;
            if (ritualSteps.length !== expected) failures.push('ritual_count');
            for (const step of main.steps || []) {
                if (step.group === 'ritual' && !(run.interactables || []).some((entry) => entry.uid === step.targetUid)) {
                    failures.push('ritual_object_missing');
                }
            }
            const final = (main.steps || []).find((step) => step.key === 'final');
            if (!final || !(run.interactables || []).some((entry) => entry.uid === final.targetUid)) {
                failures.push('final_missing');
            }
        }
        const sideTargets = (run.quests.targets || []).filter((target) => (
            target.kind === QUEST_TARGET_KINDS.SIDE
        ));
        if (sideTargets.length > 3) failures.push('too_many_sides');
        if (sideTargets.filter((target) => target.dangerous).length > 1) failures.push('too_many_danger');
        if (new Set(sideTargets.map((target) => target.templateId)).size !== sideTargets.length) {
            failures.push('duplicate_side');
        }
        for (const worldObject of run.interactables || []) {
            if (!isWalkable(map, worldObject.x, worldObject.y, 8)) {
                failures.push(`object_blocked:${worldObject.uid}`);
            }
        }
        for (const target of sideTargets) {
            const step = target.steps?.[0];
            if (!step || !(step.required >= 1)) failures.push(`side_required:${target.templateId}`);
            if (target.templateId === 'SID01') {
                const available = (run.monsters || []).filter((monster) => (
                    !monster.isBoss && !monster.summonedBy
                    && (!step.monsterKey || monster.key === step.monsterKey)
                )).length;
                if (available < step.required) failures.push('side_kill_dependency');
            }
            if (target.templateId === 'SID02') {
                const byRank = run.quests.stats?.kills?.byRank || {};
                const available = (step.rankIn || []).reduce((sum, rank) => sum + (byRank[rank] || 0), 0);
                // 生成时按实际生成数量校验，不依赖已击杀汇总。
                const generatedRank = (run.monsters || []).filter((monster) => (
                    !monster.isBoss && !monster.summonedBy
                    && (step.rankIn || []).includes(monster.isElite ? 'elite' : monster.isChampion ? 'champion' : 'normal')
                )).length;
                if (Math.max(available, generatedRank) < step.required) failures.push('side_elite_dependency');
            }
            if (target.templateId === 'SID07') {
                const rooms = reachableRooms(map, player.x, player.y)
                    .filter((room) => room !== map.bossRoom).length;
                if (step.required > Math.max(1, rooms)) failures.push('side_room_dependency');
            }
            for (const placement of target.placements || []) {
                if (!(run.interactables || []).some((entry) => entry.uid === placement.uid)) {
                    failures.push(`side_object_missing:${target.templateId}`);
                }
            }
            if (target.templateId === 'SID06') {
                const rooms = reachableRooms(map, player.x, player.y).length;
                if (!rooms) failures.push('side_relic_dependency');
            }
        }
        return {
            depth: d,
            seed: s,
            ok: failures.length === 0,
            failures: [...new Set(failures)].slice(0, 8),
            mainTitle: main?.title || '',
            bossKey: run.boss?.key || '',
            ritualCount: ritual?.count || 2,
            sideCount: sideTargets.length,
            templates: sideTargets.map((target) => `${target.templateId}:${target.state}`),
            interactables: (run.interactables || []).length,
        };
    }

    randomPointInRoom(rng, room) {
        const tx = rng.int(room.x + 1, room.x + room.w - 2);
        const ty = rng.int(room.y + 1, room.y + room.h - 2);
        return { x: (tx + 0.5) * 64, y: (ty + 0.5) * 64 };
    }

    /** 在指定普通房间生成一支小怪；写入可重刷标记，供空房延迟重刷复用。 */
    spawnRoomPack(run, room, roomIndex, opts = {}) {
        const cfg = TUNING.monster;
        const { rng, depth, map } = run;
        const pool = MONSTERS.filter((m) => m.minDepth <= depth);
        const packMin = Math.min(cfg.packSizeMin, cfg.packSizeMax);
        const packMax = Math.max(cfg.packSizeMin, cfg.packSizeMax);
        const count = rng.int(packMin, packMax);
        const eliteChance = Math.min(
            cfg.eliteChanceMax,
            cfg.eliteChanceBase + depth * cfg.eliteChancePerDepth,
        );
        let spawned = 0;
        for (let i = 0; i < count; i++) {
            const template = rng.weighted(pool, (m) => m.weight);
            const pos = this.randomPointInRoom(rng, room);
            if (!isWalkable(map, pos.x, pos.y, 14)) continue;
            const kind = i === 0 && rng.chance(eliteChance) ? 'elite'
                : rng.chance(cfg.championChance) ? 'champion' : 'normal';
            const m = this.createMonster(template, pos.x, pos.y, depth, kind, rng);
            m.roomIndex = roomIndex;
            m.respawnable = true;
            run.monsters.push(m);
            spawned++;
        }
        // 自动重刷属于后台行为，给出一次低调提示，让玩家知道空房已重新聚集怪物。
        if (opts.respawned && spawned > 0) this.toast('怪物重新聚集在附近房间', 'info');
    }

    /** 可重刷小怪判定：排除 Boss、召唤物、任务怪与训练木桩。 */
    isRespawnMonster(m) {
        return !!(m && m.respawnable && !m.isBoss && !m.summonedBy && !m.questSource && !m.demoDummy && !m.dead);
    }

    /** 取某点所在房间下标；不在任何房间返回 -1。 */
    roomIndexAt(map, x, y) {
        if (!map || !Array.isArray(map.rooms)) return -1;
        const tx = Math.floor(x / TILE);
        const ty = Math.floor(y / TILE);
        return map.rooms.findIndex((room) => (
            tx >= room.x && tx < room.x + room.w && ty >= room.y && ty < room.y + room.h
        ));
    }

    /** 自动重刷需要避开的可交互目标：随机事件、神殿、各类宝箱。 */
    static RESPAWN_LOCKED_KINDS = ['random_event', 'blessing_shrine', 'hidden_chest', 'cursed_chest', 'chest'];

    /** 房间内是否还有未领取的事件 / 神殿 / 宝箱；这类房间不自动重刷小怪，避免刷怪抢占交互。 */
    roomHasPendingInterest(run, roomIndex) {
        return (run.interactables || []).some((entry) => {
            if (entry.available === false || entry.state === 'done') return false;
            if (!WorldSystem.RESPAWN_LOCKED_KINDS.includes(entry.kind)) return false;
            return this.roomIndexAt(run.map, entry.x, entry.y) === roomIndex;
        });
    }

    /** 已清空的普通房间：玩家离开且不在该房间，延迟一段时间后重新刷新小怪。 */
    updateRoomRespawn(run) {
        const cfg = TUNING.monster;
        if (!cfg.roomRespawnEnabled) return;
        const map = run.map;
        if (!map || !Array.isArray(map.rooms) || !run.player) return;
        const respawn = run.roomRespawn || (run.roomRespawn = Object.create(null));
        const playerRoom = this.roomIndexAt(map, run.player.x, run.player.y);
        for (let idx = 0; idx < map.rooms.length; idx++) {
            const room = map.rooms[idx];
            if (room === map.startRoom || room === map.bossRoom || room.secret) continue;
            // 事件 / 神殿 / 宝藏房保留在原样，不重刷小怪。
            if (this.roomHasPendingInterest(run, idx)) { delete respawn[idx]; continue; }
            const occupied = run.monsters.some((m) => this.isRespawnMonster(m) && m.roomIndex === idx);
            if (occupied) { delete respawn[idx]; continue; }
            if (idx === playerRoom) {
                // 玩家仍在房内：重置离开计时，不提前刷新。
                respawn[idx] = { leftAt: this.time };
                continue;
            }
            const state = respawn[idx] || { leftAt: this.time };
            if (!state.leftAt) state.leftAt = this.time;
            if (this.time - state.leftAt >= cfg.roomRespawnDelayMs) {
                this.spawnRoomPack(run, room, idx, { respawned: true });
                delete respawn[idx];
            } else {
                respawn[idx] = state;
            }
        }
    }

    createMonster(template, x, y, depth, kind, rng, summonedBy = null, questSource = '') {
        const cfg = TUNING.monster;
        const level = clamp(
            depth * cfg.monsterLevelPerDepth + rng.int(0, Math.max(0, cfg.monsterLevelJitter)),
            1,
            cfg.monsterLevelMax,
        );
        const elite = kind === 'elite';
        const champion = kind === 'champion';
        const mods = [];
        if (elite) {
            const picked = rng.shuffle(ELITE_MODS).slice(0, rng.chance(cfg.eliteDoubleModChance) ? 2 : 1);
            mods.push(...picked);
        }
        let hpMult = 1;
        let dmgMult = 1;
        let speedMult = 1;
        let defenseMult = 1;
        let attackSpeedMult = 1;
        let dodge = 0;
        let lifesteal = 0;
        let summonOnAggro = false;
        const resist = Object.assign({}, template.resist || {});
        for (const mod of mods) {
            if (mod.mods.hp) hpMult *= mod.mods.hp;
            if (mod.mods.defense) defenseMult *= mod.mods.defense;
            if (mod.mods.speed) speedMult *= mod.mods.speed;
            if (mod.mods.attackSpeed) attackSpeedMult *= mod.mods.attackSpeed;
            if (mod.mods.dodge) dodge = Math.max(dodge, mod.mods.dodge);
            if (mod.mods.lifesteal) lifesteal = Math.max(lifesteal, mod.mods.lifesteal);
            if (mod.mods.summonOnAggro) summonOnAggro = true;
            for (const key of ['fire', 'cold', 'light', 'poison', 'physical']) {
                if (mod.mods[key + 'Res']) resist[key] = (resist[key] || 0) + mod.mods[key + 'Res'];
            }
        }
        if (champion) {
            hpMult *= cfg.championHpMult;
            dmgMult *= cfg.championDamageMult;
        }
        if (elite) {
            hpMult *= cfg.eliteHpMult;
            dmgMult *= cfg.eliteDamageMult;
        }
        const wsMods = worldstoneMonsterMultipliers(this.world?.profile);
        const hp = Math.round(template.hp * (1 + level * cfg.hpLevelScale) * hpMult * cfg.hpGlobalMult * wsMods.hp);
        const damage = template.damage * (1 + level * cfg.damageLevelScale) * dmgMult * cfg.damageGlobalMult * wsMods.damage;
        const name = elite
            ? `精英 · ${template.name}`
            : champion ? `强化 · ${template.name}` : template.name;
        return {
            id: uid('m'),
            key: template.key,
            template,
            name,
            tags: template.tags || [],
            x, y,
            spawnX: x,
            spawnY: y,
            radius: template.radius,
            hp,
            maxHp: hp,
            damage,
            defense: template.defense * (1 + level * cfg.defenseLevelScale) * defenseMult * wsMods.defense,
            speed: template.speed * speedMult,
            attackRange: template.attackRange,
            attackCd: Math.max(0.9, template.attackCd * (champion ? cfg.championAttackCdMult : 1) / attackSpeedMult),
            attackTimer: rng.range(800, 1400),
            aggroRange: template.aggro,
            aggroed: false,
            ai: template.ai || 'melee',
            projectileDef: template.projectile || null,
            special: template.special || null,
            element: template.element || 'physical',
            resist,
            color: template.color,
            accent: template.accent,
            exp: template.exp * (1 + depth * cfg.expDepthScale)
                * (elite ? cfg.eliteExpMult : champion ? cfg.championExpMult : 1) * cfg.expGlobalMult,
            gold: template.gold * (elite ? cfg.eliteGoldMult : champion ? cfg.championGoldMult : 1) * cfg.goldGlobalMult,
            level,
            isElite: elite,
            isChampion: champion,
            isBoss: false,
            eliteMods: mods,
            dodge,
            lifesteal,
            summonOnAggro,
            onDeath: mods.find((m) => m.onDeath)?.onDeath || null,
            addElement: mods.find((m) => m.addElement)?.addElement || null,
            slowUntil: 0,
            slowAmount: 0,
            stunUntil: 0,
            rootUntil: 0,
            weakenUntil: 0,
            weakenAmount: 0,
            disableUntil: 0,
            disableLockUntil: 0,
            castWindup: 0,
            hookWindup: 0,
            blinkWindup: 0,
            chargeWindup: 0,
            chargeDir: null,
            chargeMeta: null,
            fanWindup: null,
            flayerCd: 2200,
            attackFacing: null,
            burn: null,
            burnTick: 0,
            burnAccum: 0,
            burnFloatTimer: 0,
            burnStacks: 0,
            burnDetonateUntil: 0,
            holyMark: null,
            hitFlash: 0,
            kbX: 0, kbY: 0, kbUntil: 0,
            dead: false,
            facing: 1,
            facingDir: { x: 1, y: 0 },
            attackSeq: 0,
            dash: null,
            summonCd: rng.range(3000, 8000),
            healCd: rng.range(2000, 5000),
            chargeCd: rng.range(2500, 6000),
            summonedBy,
            questSource: questSource || '',
            eliteAura: elite ? (mods[0]?.color || '#e0a83f') : null,
        };
    }

    createBoss(def, x, y, depth, rng) {
        const cfg = TUNING.monster;
        const wsMods = worldstoneMonsterMultipliers(this.world?.profile);
        const hp = Math.round(def.hp * (cfg.bossHpBase + depth * cfg.bossHpDepthScale) * cfg.hpGlobalMult * wsMods.hp);
        const damage = def.damage * (1 + depth * cfg.bossDamageDepthScale) * cfg.damageGlobalMult * wsMods.damage;
        const abilities = def.abilities.map((a) => ({ ...a, timer: a.cooldown * rng.range(0.55, 0.85) }));
        return {
            id: uid('boss'),
            key: def.key,
            template: def,
            name: def.name,
            tags: def.tags || [],
            x, y,
            spawnX: x,
            spawnY: y,
            radius: def.radius,
            hp,
            maxHp: hp,
            damage,
            defense: def.defense * (1 + depth * cfg.bossDefenseDepthScale) * wsMods.defense,
            speed: def.speed,
            attackRange: def.attackRange,
            attackCd: def.attackCd,
            attackTimer: 1000,
            aggroRange: def.aggro,
            aggroed: false,
            ai: 'melee',
            element: def.element || 'physical',
            resist: Object.assign({}, def.resist || {}),
            color: def.color,
            accent: def.accent,
            exp: def.exp * (1 + depth * cfg.bossExpDepthScale) * cfg.expGlobalMult,
            gold: def.gold * (1 + depth * cfg.bossGoldDepthScale) * cfg.goldGlobalMult,
            level: cfg.bossLevelBase + depth * cfg.bossLevelPerDepth,
            isElite: false,
            isChampion: false,
            isBoss: true,
            eliteMods: [],
            dodge: 0,
            lifesteal: 0,
            slowUntil: 0,
            slowAmount: 0,
            stunUntil: 0,
            rootUntil: 0,
            weakenUntil: 0,
            weakenAmount: 0,
            disableUntil: 0,
            disableLockUntil: 0,
            castWindup: 0,
            hookWindup: 0,
            blinkWindup: 0,
            chargeWindup: 0,
            chargeDir: null,
            chargeMeta: null,
            fanWindup: null,
            flayerCd: 2200,
            attackFacing: null,
            burn: null,
            burnTick: 0,
            burnAccum: 0,
            burnFloatTimer: 0,
            burnStacks: 0,
            burnDetonateUntil: 0,
            holyMark: null,
            hitFlash: 0,
            kbX: 0, kbY: 0, kbUntil: 0,
            dead: false,
            facing: 1,
            facingDir: { x: 1, y: 0 },
            attackSeq: 0,
            abilities,
            phase: 1,
            dash: null,
            introTimer: 1100,
            hitFlashMax: 90,
        };
    }

    /* ------------------------------------------------------------------ */
    /* 主循环                                                             */
    /* ------------------------------------------------------------------ */

    update(deltaMs) {
        const w = this.world;
        // 模型工坊（Lab）：纯查看 / 精修场景，不推进任何玩法时钟与战斗逻辑。
        if (w.area === 'lab') {
            w.view.time += deltaMs;
            return;
        }
        // 营地区域走独立和平更新；绝不进入地牢 AI/投射物/冷却/clockMs 分支。
        if (w.area === 'camp') {
            this.updateCamp(deltaMs);
            return;
        }
        // 面板、加载、竖屏或后台时冻结玩法，不推进战斗和药水冷却。
        if (!this.canCombatAct(w.run)) {
            this.world.view.time += deltaMs;
            w.view.skillAim = null;
            w.view.canPickup = false;
            return;
        }
        const run = w.run;
        const dt = Math.min(deltaMs, 50);
        const dtSec = dt / 1000;
        // 命中停顿：窗口内敌人世界/投射物/特效近冻结，玩家输入仍按原速；低端粗指针机关闭。
        const stopping = !this.lowPower && this.time < this.hitStopUntil;
        const stopScale = stopping ? 0.12 : 1;
        const worldDt = dt * stopScale;
        const worldDtSec = worldDt / 1000;
        if (w.demoState?.active) this.updateClassDemo(dt);
        this.time += dt;
        run.elapsed += dt;
        run.frameDtSec = worldDtSec;
        // 玩法时钟只在可战斗分支推进；面板/加载/竖屏/后台/营地全部冻结。
        run.clockMs = (run.clockMs || 0) + dt;
        if (run.quests) run.quests.clockMs = run.clockMs;
        w.view.time = this.time;
        w.view.shake = Math.max(0, w.view.shake - dt * 0.012);
        w.view.damageFlash = Math.max(0, w.view.damageFlash - dt * 0.0025);
        w.view.levelUpFlash = Math.max(0, w.view.levelUpFlash - dt * 0.001);

        const frame = this.input ? this.input.sample() : null;
        // 战场提示在本帧移动完成后按真实落点重新计算。
        w.view.skillAim = null;
        const player = run.player;
        const stats = run.stats;

        if (player.hurt > 0) player.hurt = Math.max(0, player.hurt - dt);
        if (player.invuln > 0) player.invuln = Math.max(0, player.invuln - dt);

        this.updateBuffs(run, dt);
        // 祝福计时与周期触发只在可战斗分支推进。
        this.updateBlessingTicks(run, dt);
        this.updateInteractChannels(run);
        if (!this.canCombatAct(run)) return;
        this.updatePlayerInput(run, frame, dtSec);
        if (!this.canCombatAct(run)) return;
        this.updateRoomVisit(run);
        w.view.skillAim = this.previewSkillAim(run, frame?.skillAim);
        this.tutorial.update(run);
        this.updateWhirlwind(run, worldDt);
        this.updateSkillChannels(run, worldDt);
        this.updateBlizzard(run, worldDt);
        this.updateHolyFire(run);
        this.tryAutoHpPotion(run);
        this.tryAutoMpPotion(run);
        this.updateRegen(run, dtSec);
        // B1b：血怒窗口过期即归零（仅本 run 临时态）。
        if (run.rageStacks && this.time >= (run.rageUntil || 0)) run.rageStacks = 0;
        this.updateMonsters(run, worldDt, worldDtSec);
        this.updateRoomRespawn(run);
        this.updateAllies(run, worldDt);
        this.updateProjectiles(run, worldDtSec);
        this.updateTelegraphs(run, worldDt);
        this.updateTraps(run, worldDt);
        this.updateBossZones(run, worldDt, worldDtSec);
        this.updateEffects(run, worldDt);
        this.updateGroundItems(run, worldDt);
        this.updateCamera(run, dtSec);
        this.updatePrompt(run);
        this.updateQuestCues(run, dt);
        // 余烬之声只在可战斗分支推进：暂停/营地/加载不会悄悄消耗节流。
        this.voiceCooldownMs = Math.max(0, this.voiceCooldownMs - dt);
        this.voiceTimer += dt;
        if (this.voiceTimer >= 250) {
            this.voiceTimer = 0;
            this.updateVoice(run);
        }
        this.sideTimer += dt;
        if (this.sideTimer >= 500) {
            this.sideTimer = 0;
            this.tickSideDeadlines(run);
        }

        this.visTimer += dt;
        if (this.visTimer >= VIS_INTERVAL) {
            this.visTimer = 0;
            markVisibility(run.map, player.x, player.y, run.stats.revealRadius || 8.5);
        }

        if (player.hp <= 0 && !player.dead) this.playerDeath(run);

        this.uiTimer += dt;
        if (this.uiTimer >= UI_INTERVAL) {
            this.uiTimer = 0;
            this.notify();
        }
        this.saveTimer += dt;
        if (this.saveTimer >= SAVE_INTERVAL) {
            this.saveTimer = 0;
            this.flushSave();
            // 与角色存档同频保存层间检查点；恢复后本层已用尽时不重复写入。
            this.saveCurrentRunCheckpoint('auto');
        }
    }

    updatePlayerInput(run, frame, dtSec) {
        if (!frame) return;
        const p = run.player;
        const stats = run.stats;
        let move = frame.move || { x: 0, y: 0 };
        if (this.testMove) {
            move = this.testMove;
        }
        const skillPressed = !!frame.skills?.some((value) => value > 0);
        run.skillHeld = Array.isArray(frame.skillHeld) ? frame.skillHeld : [];
        const staminaMax = sprintStaminaMax(stats);
        const wantsMove = !!(move.x || move.y);
        if (!frame.sprintHeld || !wantsMove) p.sprintLocked = false;
        if ((p.stamina || 0) >= staminaMax) p.sprintLocked = false;
        // 地狱火引导期间锁定冲刺/位移。
        const channelingInferno = !!this.infernoChannel(run);
        const channelingOrb = !!this.orbFlashChannel(run);
        const wantsSprint = !!frame.sprintHeld && wantsMove && !p.sprintLocked && !channelingInferno && (p.stamina || 0) > 0;
        p.sprinting = wantsSprint;
        if (channelingOrb) {
            // 球状闪现位移通道：位置由通道穿墙推进，移动输入只用于平滑转向；不再走走路碰撞推人。
            // 否则穿墙后 moveCircle 被墙体挡住，moveDir 残留旧方向导致转向失灵，走路位移也会拉扯通道速度。
            if (move.x || move.y) p.moveDir = norm(move.x, move.y);
        } else if ((move.x || move.y) && !(p.rootUntil && p.rootUntil > this.time)) {
            let speed = TUNING.player.moveSpeed * (1 + (stats.moveSpeed || 0) / 100);
            if (wantsSprint) speed *= TUNING.player.sprintSpeedMult;
            // 怪物附加的减速（水洼/尖啸/霜环等）：取最强一档，时长刷新不叠层。
            if (p.slowUntil && p.slowUntil > this.time) speed *= 1 - (p.slowAmount || 0);
            const res = moveCircle(run.map, p.x, p.y, move.x * speed * dtSec, move.y * speed * dtSec, p.radius);
            const dx = res.x - p.x;
            const dy = res.y - p.y;
            p.x = res.x;
            p.y = res.y;
            if (Math.hypot(dx, dy) > 0.001) {
                p.moveDir = norm(dx, dy);
                // 历史鼠标位置只是瞄准参考，不应把没有攻击的走路朝向锁死。
                if (!frame.attackHeld && !skillPressed && !frame.skillAiming && !frame.skillAim
                    && this.time >= (p.facingLockUntil || 0)) p.facing = p.moveDir;
            }
        }
        if (frame.aimActive && (frame.attackHeld || skillPressed) && (frame.aim.x || frame.aim.y)) {
            p.facing = norm(frame.aim.x, frame.aim.y);
        }
        if (frame.skillAim && frame.skillAim.dir && (frame.skillAim.dir.x || frame.skillAim.dir.y)) {
            p.facing = norm(frame.skillAim.dir.x, frame.skillAim.dir.y);
        }

        if (frame.skills) {
            for (let i = 0; i < frame.skills.length; i++) {
                if (frame.skills[i] <= 0) continue;
                // 引导/位移通道已在引导中：本次采样到的按下边缘可能与事件直投是同一次按键，
                // 通道已占用该槽位就不要再走一次 castSkill，避免重复新建通道。
                if ((run.player.channels || []).some((c) => c.skillIndex === i)) continue;
                this.castSkill(i, frame.aimActive ? frame.aim : null);
            }
        }
        // 技能按住（尚未拖出方向也算）和释放优先，不让普攻覆盖朝向。
        const aimingSkill = frame.skillAiming || !!frame.skillAim;
        if (!aimingSkill && !skillPressed && this.time >= (p.autoAttackResumeAt || 0)
            && this.canBasicAttack(run) && this.time >= p.attackCd) {
            if (frame.attackHeld) {
                this.basicAttack(run, frame.aimActive ? frame.aim : p.facing);
            } else {
                const target = this.nearestBasicTarget(run);
                if (target) this.basicAttack(run, norm(target.x - p.x, target.y - p.y), target);
            }
        }
        if (frame.potions) {
            if (frame.potions[0] > 0) this.usePotion('hp');
            if (frame.potions[1] > 0) this.usePotion('mp');
        }
        if (frame.townScroll > 0) return this.useTownScroll();
        // F 与现有触屏交互按钮共用输入动作，统一进入 requestInteract。
        if (frame.interact > 0) this.requestInteract('keyboard');
    }

    /* ------------------------------------------------------------------ */
    /* 基础攻击与技能                                                     */
    /* ------------------------------------------------------------------ */

    canCombatAct(run = this.world.run) {
        return !!run && run === this.world.run && !!this.world.profile
            && this.world.screen === 'playing' && this.state.is('playing')
            && !this.world.ui.openPanel && !run.player.dead && run.player.hp > 0
            && !isLoadingBlocking()
            && !(typeof window !== 'undefined' && window.innerHeight > window.innerWidth + 8)
            && !(typeof document !== 'undefined' && document.hidden);
    }

    canBasicAttack(run) {
        return this.canCombatAct(run)
            && (!this.tutorial.active || this.tutorial.data.step === 'attack');
    }

    /** 自动普攻只选择最近的当前有效目标，不移动玩家，也不改变主动技能。 */
    nearestBasicTarget(run) {
        const p = run.player;
        const basic = getClass(this.world.profile.classId).basic;
        const ranged = basic.type === 'projectile';
        const reveal = (run.stats.revealRadius || 8.5) * TILE;
        let closest = null;
        let best = Infinity;
        for (const monster of run.monsters) {
            if (monster.dead || monster.hp <= 0 || (this.tutorial.active && !monster.tutorialGuide)) continue;
            // 先用平方距离过滤，避免对每个怪物都做一次 Math.hypot。
            const dx = monster.x - p.x;
            const dy = monster.y - p.y;
            const distanceSq = dx * dx + dy * dy;
            const range = ranged ? reveal : (basic.range || 70) + monster.radius;
            if (distanceSq > range * range || distanceSq >= best) continue;
            if (ranged) {
                const tx = Math.floor(monster.x / TILE);
                const ty = Math.floor(monster.y / TILE);
                if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H
                    || run.map.visible[ty * MAP_W + tx] !== 1) continue;
                if (!this.isPointOnScreen?.(run, monster.x, monster.y)) continue;
            }
            if (!hasLineOfSight(run.map, p.x, p.y, monster.x, monster.y)) continue;
            closest = monster;
            best = distanceSq;
        }
        return closest;
    }

    allyById(run, id) {
        if (!id) return null;
        return run.allies.find((a) => a.id === id && ['wolf', 'bear'].includes(a.type) && a.hp > 0) || null;
    }

    /** 怪物仇恨目标：优先被狼嘲讽的狼，否则就近在玩家与存活狼之间选最近者。 */
    hateTarget(run, m) {
        const p = run.player;
        const taunt = this.allyById(run, m.hateAllyId);
        if (taunt) return { kind: 'ally', ally: taunt, x: taunt.x, y: taunt.y };
        let best = dist(p, m);
        let target = { kind: 'player', x: p.x, y: p.y };
        for (const a of run.allies) {
            if (!['wolf', 'bear'].includes(a.type) || a.hp <= 0) continue;
            const d = dist(a, m);
            if (d < best) {
                best = d;
                target = { kind: 'ally', ally: a, x: a.x, y: a.y };
            }
        }
        return target;
    }

    damageAlly(run, ally, amount, element, sourceName, action = 'basic') {
        if (!ally || ally.hp <= 0) return 0;
        const mult = TUNING.passive.druidWolfDamageTakenMult ?? 1;
        const dmg = Math.max(1, Math.round(amount * mult));
        const before = ally.hp;
        ally.hp -= dmg;
        diagnostics?.incoming(sourceName, { action }, element, before, ally.hp, amount, dmg, 'hit', { mult }, ally.id);
        ally.lastHitAt = this.time;
        this.addFloating(ally.x, ally.y - ally.radius - 10, `-${dmg}`, '#c9d8b8', 0.6, false, { category: 'normalDamage' });
        if (ally.hp <= 0) {
            ally.hp = 0;
            this.effect('death', ally.x, ally.y, '#9ad88a', 0.5, 30);
            for (const m of run.monsters) if (m.hateAllyId === ally.id) m.hateAllyId = null;
            if (ally.type === 'bear') run.bearDeadAt = this.time;
            run.allies = run.allies.filter((a) => a !== ally);
        }
        return dmg;
    }

    basicAttack(run, aim, autoTarget = null) {
        if (!this.canBasicAttack(run) || this.time < run.player.attackCd) return false;
        const p = run.player;
        const stats = run.stats;
        const cls = getClass(this.world.profile.classId);
        const basic = cls.basic;
        const cooldownReduce = clamp(blessingQuery(run.blessings, 'offense.cooldown', { depth: run.depth }), 0, 50);
        const basicCooldownMult = this.world.profile.classId === 'sorceress'
            ? TUNING.passive.sorceressBasicCooldownMult : 1;
        const cooldown = Math.max(150, basic.cooldown * basicCooldownMult / (1 + stats.attackSpeed / 100))
            * Math.max(0.5, 1 - cooldownReduce / 100);
        this.quests.cancelChannels(run, 'attack');
        p.attackCd = this.time + cooldown;
        p.facingLockUntil = this.time + Math.min(cooldown, 260);
        const dir = (aim && (aim.x || aim.y)) ? norm(aim.x, aim.y) : p.facing;
        p.facing = dir;
        // 惩戒冲锋标记：下次攻击若范围内有敌人则冲锋过去砸击，否则仅清除标记。
        if (p.smiteMark) {
            if (this.time >= p.smiteMark.until) {
                p.smiteMark = null;
            } else {
                const mark = p.smiteMark;
                p.smiteMark = null;
                const chargeSkill = cls.skills.find((s) => s.id === 'charge');
                const chargeRange = chargeSkill?.distance || 205;
                const smiteTarget = this.nearestSmiteTarget(run, chargeRange);
                if (smiteTarget) this.deliverSmiteCharge(run, mark, smiteTarget);
            }
        }
        // 有界事实记录供诊断读取；不参与目标选择或伤害计算。
        run.basicAttackCount = (run.basicAttackCount || 0) + 1;
        run.lastBasicAttack = {
            seq: run.basicAttackCount, time: this.time, source: autoTarget ? 'auto' : 'manual',
            targetId: autoTarget?.id || '', dx: dir.x, dy: dir.y,
            x: p.x, y: p.y, targetDistance: autoTarget ? dist(p, autoTarget) : 0,
        };
        this.emitTest('game.basicattack', run.lastBasicAttack);
        this.wearEquippedWeapon();
        if (basic.type === 'projectile') {
            const amount = basic.base + this.world.profile.level * (basic.levelScale || 0) + (stats.magic || 0);
            const shots = 1 + Math.floor(clamp(blessingQuery(run.blessings, 'projectile.count', { depth: run.depth }), 0, 3));
            const pierce = Math.floor(clamp(blessingQuery(run.blessings, 'projectile.pierce', { depth: run.depth }), 0, 5));
            const each = (amount + (stats.magicDamage || 0)) / Math.max(1, shots);
            const baseAngle = Math.atan2(dir.y, dir.x);
            const ttl = Math.max(1.4, ((run.stats.revealRadius || 8.5) * TILE - 18) / basic.speed + 0.1);
            for (let i = 0; i < shots; i++) {
                const angle = baseAngle + (shots > 1 ? (i - (shots - 1) / 2) * 0.14 : 0);
                const sx = Math.cos(angle);
                const sy = Math.sin(angle);
                this.spawnProjectile({
                    x: p.x + sx * 18,
                    y: p.y + sy * 18,
                    vx: sx * basic.speed,
                    vy: sy * basic.speed,
                    radius: basic.radius || 8,
                    parts: [{ amount: each, element: 'magic' }],
                    owner: 'player',
                    color: basic.color || '#b68cff',
                    ttl,
                    pierce,
                    sourceSkill: 'basic',
                });
                this.effect('spark', p.x + sx * 18, p.y + sy * 18, basic.color || '#b68cff', 0.18, 22);
            }
            this.sfx?.play('cast');
        } else {
            const angle = Math.atan2(dir.y, dir.x);
            const parts = this.weaponParts(basic.weaponScale || 1);
            const blessed = p.buffs.some((b) => b.id === 'blessed_blade');
            const blessedMult = TUNING.passive.blessedBladeStrikeDamageMult;
            const doubleEdge = p.buffs.some((b) => b.id === 'double_edge');
            if (doubleEdge) {
                // 双刃剑：附加按自身最大生命比例的额外物理伤害。
                const edgeBonus = Math.max(1, Math.round(stats.maxLife * TUNING.passive.doubleEdgeLifeRatio));
                parts.push({ amount: edgeBonus, element: 'physical' });
            }
            const damageConvert = p.buffs.some((b) => b.id === 'damage_convert');
            let hits = 0;
            const hitIds = new Set();
            for (const m of run.monsters) {
                if (m.dead) continue;
                const mx = m.x - p.x;
                const my = m.y - p.y;
                const reach = (basic.range || 70) + m.radius;
                if (mx * mx + my * my > reach * reach) continue;
                if (!hasLineOfSight(run.map, p.x, p.y, m.x, m.y)) continue;
                const a = Math.atan2(m.y - p.y, m.x - p.x);
                if (angleDiff(a, angle) > (basic.arc || 1.8) / 2) continue;
                if (blessed) {
                    // 祝福之剑：双次 75% 武器伤害各自结算特效；第一次不附加生命移除，第二次附加一次。
                    const p1 = this.weaponParts((basic.weaponScale || 1) * blessedMult);
                    const p2 = this.weaponParts((basic.weaponScale || 1) * blessedMult);
                    this.damageMonster(run, m, p1, { source: 'basic', lifeRemovalApplied: true });
                    this.damageMonster(run, m, p2, { source: 'basic' });
                    this.effect('blade_strike', m.x, m.y, '#ffe9a8', 0.35, 0, Math.atan2(m.y - p.y, m.x - p.x));
                } else {
                    this.damageMonster(run, m, parts, { source: 'basic' });
                }
                // 狼人变形：攻击叠加撕裂 DoT（物理，持续 4 秒）。
                if (this.activeBranchForSkill({ id: 'thorn_bind' }).id === 'werewolf_form' || p.buffs.some((b) => b.id === 'werewolf_form')) {
                    m.burn = { dps: 6 + (this.world.profile?.skills.thorn_bind || 0) * 2, until: this.time + 4000, element: 'physical' };
                    m.burnAccum = 0;
                    m.burnFloatTimer = 0;
                }
                hitIds.add(m.id);
                hits++;
            }
            // 狂战斧被动：每次挥击命中至少 1 个目标后，以玩家为顶点朝普攻方向 110° 扇形分裂一次；
            // 本次已被普攻命中的目标不再重复吃分裂。
            if (hits > 0 && this.activeBranchForSkill({ id: 'whirlwind' }).id === 'battle_axe_split') {
                this.splitDamageAround(run, parts[0]?.amount || 0, this.world.profile?.skills.whirlwind || 0, angle, hitIds);
            }
            // 双刃剑：按挥击结算，每次普攻挥击只扣一次 4% 最大生命（多目标不叠加、不致死）。
            if (doubleEdge && hits > 0) {
                const selfLoss = Math.max(1, Math.round(stats.maxLife * TUNING.passive.doubleEdgeSelfLossRatio));
                const before = p.hp;
                p.hp = Math.max(1, p.hp - selfLoss);
                diagnostics?.direct('player', 'double_edge', 'physical', before, p.hp, selfLoss);
            }
            // 伤害转化：每次普攻命中至少 1 个目标消耗 4% 最大法力（多目标只扣一次）；先尝试自动蓝药，仍不足才关闭。
            if (damageConvert && hits > 0) {
                const cost = Math.max(1, Math.round((run.stats.maxMana || 30) * TUNING.passive.damageConvertManaPerHitRatio));
                if (p.mana < cost) this.usePotion('mp', true);
                if (p.mana < cost) {
                    p.mana = 0;
                    p.buffs = p.buffs.filter((b) => b.id !== 'damage_convert');
                    this.refreshStats(run);
                    this.toast('伤害转化因法力不足自动关闭', 'info');
                } else {
                    p.mana -= cost;
                }
            }
            // 祝福之剑：每次命中扣蓝；扣前先尝试自动蓝药，蓝量耗尽自动关闭。
            if (blessed && hits > 0) {
                const cost = Math.max(1, Math.round((run.stats.maxMana || 30) * TUNING.passive.blessedBladeManaPerHitRatio));
                if (p.mana < cost) this.usePotion('mp', true);
                p.mana -= cost;
                if (p.mana <= 0) {
                    p.mana = 0;
                    p.buffs = p.buffs.filter((b) => b.id !== 'blessed_blade');
                    this.refreshStats(run);
                    this.toast('祝福之剑因法力不足关闭', 'info');
                }
            }
            const slashColor = doubleEdge ? '#ff3b30' : (basic.color || '#e9e2d2');
            this.effect('slash', p.x, p.y, slashColor, 0.18, basic.range || 70, angle, basic.arc || 1.8);
            this.sfx?.play(hits ? 'swingHit' : 'swing');
        }
    }

    weaponParts(scale = 1) {
        const stats = this.world.run.stats;
        const physical = Math.round((stats.weaponMin + Math.random() * Math.max(1, stats.weaponMax - stats.weaponMin)) * scale);
        const parts = [{ amount: physical, element: 'physical' }];
        for (const element of ['fire', 'cold', 'light', 'poison']) {
            const amount = stats[element + 'Damage'] || 0;
            if (amount > 0) parts.push({ amount: amount * 0.55, element });
        }
        return parts;
    }

    skillDamageParts(skill, rank) {
        const stats = this.world.run.stats;
        const profile = this.world.profile;
        const level = profile.level;
        const physical = skill.element === 'physical';
        let amount;
        if (physical) {
            const weapon = (stats.weaponMin + Math.random() * Math.max(1, stats.weaponMax - stats.weaponMin)) * (skill.weaponScale || 1);
            amount = weapon + (skill.base || 0) + rank * (skill.perRank || 0) + level * (skill.levelScale || 0);
        } else {
            const elemBonus = stats[skill.element + 'Damage'] || 0;
            amount = (skill.base || 0) + rank * (skill.perRank || 0) + level * (skill.levelScale || 0)
                + elemBonus + (stats.skillBonus || 0) * 5;
        }
        const parts = [{ amount: Math.max(1, Math.round(amount)), element: skill.element || 'physical' }];
        if (skill.element !== 'magic' && skill.element !== 'holy') {
            for (const element of ['fire', 'cold', 'light', 'poison']) {
                if (element === skill.element) continue;
                const extra = stats[element + 'Damage'] || 0;
                if (extra > 0) parts.push({ amount: extra * 0.35, element });
            }
        }
        return parts;
    }

    /** 共用辅助索敌：只选择已照亮、屏幕内、无遮挡且仍存活的最近敌人。 */
    nearestSkillTarget(run) {
        const p = run.player;
        const reveal = (run.stats.revealRadius || 8.5) * TILE;
        let closest = null;
        let best = Infinity;
        for (const monster of run.monsters) {
            if (monster.dead || monster.hp <= 0 || (this.tutorial.active && !monster.tutorialGuide)) continue;
            const dx = monster.x - p.x;
            const dy = monster.y - p.y;
            const distanceSq = dx * dx + dy * dy;
            if (distanceSq > reveal * reveal || distanceSq >= best) continue;
            const tx = Math.floor(monster.x / TILE);
            const ty = Math.floor(monster.y / TILE);
            if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H
                || run.map.visible[ty * MAP_W + tx] !== 1) continue;
            if (this.isPointOnScreen && !this.isPointOnScreen(run, monster.x, monster.y)) continue;
            if (!hasLineOfSight(run.map, p.x, p.y, monster.x, monster.y)) continue;
            closest = monster;
            best = distanceSq;
        }
        return closest;
    }

    /**
     * 分支改变施法形态时的有效释放定义：暴风雪沿用霜环的伤害/半径，
     * 但按「地面落点技能」参与辅助锁敌、射程截断与拖拽选点。
     */
    effectiveCastSkill(skill, branch) {
        if (skill?.id === 'frost_nova' && branch?.id === 'blizzard') {
            const range = Number(branch.range) > 0 ? Number(branch.range) : 285;
            const radius = Number(branch.radius) > 0 ? Number(branch.radius) : (skill.radius || 165);
            return { ...skill, type: 'ground', range, radius };
        }
        if (skill?.id === 'fireball' && branch?.id === 'flame_core') {
            return {
                ...skill,
                branchDamageMult: Number(branch.damageMult) > 0 ? Number(branch.damageMult) : 1,
                branchRadiusMult: Number(branch.radiusMult) > 0 ? Number(branch.radiusMult) : 1,
            };
        }
        return skill;
    }

    /** 预览与释放共用：方向技能辅助锁敌，落点技能额外按最大射程截断。 */
    resolveSkillCast(run, skill, aim, options = {}) {
        const p = run.player;
        const directional = ['projectile', 'beam', 'ground', 'blink', 'charge'].indexOf(skill.type) >= 0;
        const hasAim = !!aim && !!(aim.x || aim.y);
        const manualPower = Number.isFinite(options.power);
        // ground 落地技能：鼠标悬停方向只是朝向参考，不视为手动选点；只有拖拽力度或显式 assist:false 才算手动，否则快捷施法自动锁最近敌人脚下。
        const manualAim = hasAim && (skill.type !== 'ground' || options.assist === false || manualPower);
        const assisted = directional && (options.assist === true || (options.assist !== false && !manualAim));
        const target = assisted ? this.nearestSkillTarget(run) : null;
        let dir = hasAim ? norm(aim.x, aim.y) : p.facing;
        const range = skill.range || skill.distance || (skill.type === 'projectile'
            ? (skill.speed || 430) * 1.8 + 20 : skill.radius || 100);
        let distance = range;
        if (target) {
            const dx = target.x - p.x;
            const dy = target.y - p.y;
            const targetDistance = Math.hypot(dx, dy);
            if (targetDistance > 0.0001) dir = norm(dx, dy);
            distance = Math.min(range, targetDistance);
        } else if (!assisted && skill.type === 'ground' && Number.isFinite(options.power)) {
            // 手动拖拽既能指定方向，也能指定落点远近；没有触控力度的键鼠保持原射程。
            distance = range * clamp(options.power, 0, 1);
        }
        return {
            dir, assisted, directional, range, targetId: target?.id || '',
            point: { x: p.x + dir.x * distance, y: p.y + dir.y * distance },
        };
    }

    previewSkillAim(run, aimState) {
        if (!aimState || !aimState.directional) return null;
        const base = getClass(this.world.profile.classId).skills[aimState.index];
        if (!base) return null;
        const skill = this.effectiveCastSkill(base, this.activeBranchForSkill(base));
        const resolved = this.resolveSkillCast(run, skill, aimState.dir, {
            assist: aimState.assisted, power: aimState.power,
        });
        return { ...aimState, ...resolved, ground: skill.type === 'ground', radius: skill.radius || 0 };
    }

    castSkill(index, aim, options = {}) {
        const w = this.world;
        const run = w.run;
        const blocked = !this.canCombatAct(run);
        if (blocked) return { ok: false, reason: 'blocked' };
        const profile = w.profile;
        if (this.tutorial.active && this.tutorial.data.step !== 'attack') return;
        const cls = getClass(profile.classId);
        const skill = cls.skills[index];
        if (!skill) return { ok: false, reason: 'unknown_skill', index };
        // 引导中再次按下火焰技能：立即取消引导，不受冷却/法力门槛拦截。
        if (skill.id === 'fireball' && this.infernoChannel(run)) {
            this.endChannel(run, 'inferno');
            this.notify();
            return { ok: true, skill: skill.id, cancelled: true };
        }
        // 球状闪现再次按下：立即结束位移通道，不重复新建。
        if (skill.id === 'chain_lightning' && this.orbFlashChannel(run)) {
            this.endChannel(run, 'orb_flash');
            this.notify();
            return { ok: true, skill: skill.id, cancelled: true };
        }
        const p = run.player;
        const rank = profile.skills[skill.id] || 0;
        if (rank <= 0) {
            this.toast(`尚未学习「${skill.name}」`, 'warn');
            return { ok: false, reason: 'unlearned', skill: skill.id };
        }
        if (!this.demoActive && profile.level < skill.unlock) {
            this.toast(`「${skill.name}」需要等级 ${skill.unlock}`, 'warn');
            return { ok: false, reason: 'level_locked', skill: skill.id };
        }
        const branch = this.activeBranchForSkill(skill);
        // 开关类技能：切换不压冷却，可反复开合。
        const isToggle = (skill.id === 'holy_shield' && branch.id === 'blessed_blade')
            || (skill.id === 'frenzy' && branch.id === 'double_edge')
            || (skill.id === 'battle_cry' && branch.id === 'damage_convert')
            || (skill.id === 'thorn_bind' && branch.id === 'werewolf_form');
        // 开关技能跳过冷却，保留短窗口防抖。
        if (isToggle) {
            const last = p.lastToggleCast || {};
            if (last.skillId === skill.id && this.time - (last.time || 0) < 220) {
                return { ok: false, reason: 'toggle_debounce', skill: skill.id };
            }
            p.lastToggleCast = { skillId: skill.id, time: this.time };
        }
        // 关闭开关不耗蓝、不做蓝量检查：直接走关闭分支，修复低蓝时关不掉的体验。
        const toggleBuffId = {
            holy_shield: 'blessed_blade', frenzy: 'double_edge',
            battle_cry: 'damage_convert', thorn_bind: 'werewolf_form',
        }[skill.id];
        if (isToggle && toggleBuffId && p.buffs.some((b) => b.id === toggleBuffId)) {
            const closeRank = effectiveSkillRank(profile, run.stats, skill.id);
            if (skill.id === 'holy_shield') this.toggleBlessedBlade(run, skill, closeRank);
            else if (skill.id === 'frenzy') this.toggleDoubleEdge(run, skill, closeRank);
            else if (skill.id === 'battle_cry') this.toggleDamageConvert(run, skill, closeRank);
            else if (skill.id === 'thorn_bind') this.toggleWerewolf(run, skill, closeRank);
            this.notify();
            return { ok: true, skill: skill.id, branch: branch.id, closed: true };
        }
        const ready = p.skillCd[skill.id] || 0;
        if (!isToggle && this.time < ready) return { ok: false, reason: 'cooldown', skill: skill.id };
        if (skill.mana > 0 && p.mana < skill.mana) {
            // 只在本次合法施法中同步尝试一瓶，继续使用原 aim，不排队重试。
            const potion = this.usePotion('mp', true);
            if (potion.reason === 'blocked' || !this.canCombatAct(run)) return { ok: false, reason: 'blocked', skill: skill.id };
            if (!potion.ok || p.mana < skill.mana) {
                const message = potion.ok
                    ? '已喝一瓶法力药水，但法力仍不足，请稍后手动重试'
                    : potion.reason === 'cooldown'
                        ? '法力不足：红蓝药水共享冷却中，请稍后重试'
                        : '法力不足';
                this.toast(message, 'warn');
                this.sfx?.play('error');
                return { ok: false, reason: 'no_mana', skill: skill.id };
            }
        }
        this.quests.cancelChannels(run, 'attack');
        // 暴风雪：轻触（无拖拽力度）一律走辅助锁敌，锁定射程内最近敌人脚下；
        // 即使旧按钮仍上报 assist:false，只要没有拖拽力度也按智能施法处理。
        const blizzardBranch = skill.id === 'frost_nova' && branch.id === 'blizzard';
        const castSkillDef = this.effectiveCastSkill(skill, branch);
        const castOptions = blizzardBranch && !(Number(options.power) > 0)
            ? { ...options, assist: true } : options;
        const cast = this.resolveSkillCast(run, castSkillDef, aim, castOptions);
        const dir = cast.dir;
        p.facing = dir;
        const isInferno = skill.id === 'fireball' && branch.id === 'inferno';
        const isOrbFlash = skill.id === 'chain_lightning' && branch.id === 'orb_flash';
        // 引导/持续位移技能：按下时不压常规冷却，通道结束后再给短冷却（见 endChannel）。
        const channelSkill = isInferno || isOrbFlash;
        combatLog('[GM] cast', skill.id, '→', branch.id, 'rank', rank, 'mana', Math.round(p.mana));
        if (skill.mana > 0) p.mana -= skill.mana;
        const spd = skill.type === 'projectile' || skill.type === 'nova' || skill.type === 'beam' || skill.type === 'ground'
            ? run.stats.castSpeed : run.stats.attackSpeed;
        const cdReduce = clamp(blessingQuery(run.blessings, 'offense.cooldown', { depth: run.depth }), 0, 50);
        if (!channelSkill && !isToggle) {
            const branchCooldown = Number(branch.cooldown) > 0 ? Number(branch.cooldown) : skill.cooldown;
            p.skillCd[skill.id] = this.time + Math.max(180, branchCooldown / (1 + spd / 100))
                * Math.max(0.5, 1 - cdReduce / 100);
        } else if (isToggle) {
            p.skillCd[skill.id] = this.time;
        }
        // 回响潮汐：施法后有概率直接回响，不进入冷却。
        for (const proc of collectBlessingProcs(run.blessings, 'onCast', this.time)) {
            if (proc.effect !== 'echo') continue;
            if (channelSkill) break;
            const chance = clamp(Number(proc.value) || 0, 0, 100);
            if (Math.random() * 100 >= chance) continue;
            p.skillCd[skill.id] = this.time;
            this.effect('nova', p.x, p.y, '#b68cff', 0.55, 110);
            this.addFloating(p.x, p.y - 34, '回响', '#b68cff', 0.8, false, { category: 'status' });
            markBlessingProc(run.blessings, proc, this.time);
            break;
        }
        // 装备机制效果：施法事件（骨架阶段注册表为空，不改变既有行为）。
        dispatchItemEffects(this, run, this.world.profile, 'onCast', { skill }, this.time);
        // 触摸松手/UI 点击可在帧外施法，给本次释放保留短暂朝向优先权。
        p.autoAttackResumeAt = this.time + 180;
        p.facingLockUntil = this.time + 260;
        this.wearEquippedWeapon();
        const effRank = effectiveSkillRank(profile, run.stats, skill.id);
        // 地狱火引导期间禁止闪现/类位移技能。
        if (this.infernoChannel(run) && skill.id === 'teleport') {
            return { ok: false, reason: 'channel_blocked', skill: skill.id };
        }
        // 法师分支：地狱火引导 / 暴风雪脱手区域 / 球状闪现 / 奥能冲击。
        if (skill.id === 'fireball' && branch.id === 'inferno') {
            const tick = TUNING.passive.infernoTickMs;
            const range = TUNING.passive.infernoRangeBase + TUNING.passive.infernoRangePerRank * effRank;
            const hold = run.skillHeld?.[index] === true;
            this.beginChannel(run, {
                id: 'inferno', kind: 'inferno', skillIndex: index, dir, hold,
                until: this.time + TUNING.passive.infernoMaxChannelMs,
                nextTick: this.time, tick, manaAccum: 0, range,
            });
            this.notify();
            return { ok: true, skill: skill.id, branch: branch.id };
        }
        if (skill.id === 'frost_nova' && branch.id === 'blizzard') {
            this.spawnBlizzard(run, skill, effRank, cast.point.x, cast.point.y);
            this.notify();
            return { ok: true, skill: skill.id, branch: branch.id };
        }
        if (skill.id === 'chain_lightning' && branch.id === 'orb_flash') {
            this.beginOrbFlash(run, skill, effRank, dir, index);
            this.notify();
            return { ok: true, skill: skill.id, branch: branch.id };
        }
        if (skill.id === 'teleport' && branch.id === 'arcane_shockwave') {
            this.castArcaneShockwave(run, skill, effRank);
            this.notify();
            return { ok: true, skill: skill.id, branch: branch.id };
        }
        // 圣骑分支：圣光锤环绕 / 元素光环 / 惩戒冲锋 / 祝福之剑。
        if (skill.id === 'holy_bolt' && branch.id === 'holy_ward') {
            this.summonHolyHammers(run, skill, effRank);
            this.notify();
            return { ok: true, skill: skill.id, branch: branch.id };
        }
        if (skill.id === 'aura' && branch.id === 'elemental_aura') {
            const aura = this.cycleElementalAura(profile, effRank);
            this.refreshStats(run);
            this.toast(`光环：${aura.name}`, 'good');
            this.spawnElementAuraFx(p.x, p.y, aura.id, 100);
            this.notify();
            return { ok: true, skill: skill.id, branch: branch.id };
        }
        if (skill.id === 'charge' && branch.id === 'smite_charge') {
            this.castSmiteCharge(run, skill, effRank, dir);
            this.notify();
            return { ok: true, skill: skill.id, branch: branch.id };
        }
        if (skill.id === 'holy_shield' && branch.id === 'blessed_blade') {
            this.toggleBlessedBlade(run, skill, effRank);
            this.notify();
            return { ok: true, skill: skill.id, branch: branch.id };
        }
        // 狂战分支：双刃剑开关 / 狂战斧被动分裂 / 伤害转化怒吼 / 武器掌握暴击二次判定。
        if (skill.id === 'frenzy' && branch.id === 'double_edge') {
            this.toggleDoubleEdge(run, skill, effRank);
            this.notify();
            return { ok: true, skill: skill.id, branch: branch.id };
        }
        if (skill.id === 'battle_cry' && branch.id === 'damage_convert') {
            this.toggleDamageConvert(run, skill, effRank);
            this.notify();
            return { ok: true, skill: skill.id, branch: branch.id };
        }
        // 狂战斧 / 武器掌握为被动分支：无瞬发动作，记录装配并刷新面板。
        if ((skill.id === 'whirlwind' && branch.id === 'battle_axe_split')
            || (skill.id === 'bloodlust' && branch.id === 'weapon_mastery')) {
            this.notify();
            return { ok: true, skill: skill.id, branch: branch.id, passive: true };
        }
        // 德鲁伊分支：巨熊召唤与持久化装备 / 野性狂暴 / 狼人变形 / 自然精灵。
        if (skill.id === 'summon_wolves' && branch.id === 'summon_bear') {
            this.summonBear(run, skill, effRank);
            this.notify();
            return { ok: true, skill: skill.id, branch: branch.id };
        }
        if (skill.id === 'lava_burst' && branch.id === 'feral_rage') {
            this.castFeralRage(run, skill, effRank);
            this.notify();
            return { ok: true, skill: skill.id, branch: branch.id };
        }
        if (skill.id === 'thorn_bind' && branch.id === 'werewolf_form') {
            this.toggleWerewolf(run, skill, effRank);
            this.notify();
            return { ok: true, skill: skill.id, branch: branch.id };
        }
        if (skill.id === 'oak_sage' && branch.id === 'nature_spirit') {
            this.summonNatureSpirit(run, skill, effRank);
            this.notify();
            return { ok: true, skill: skill.id, branch: branch.id };
        }

        if (skill.type === 'projectile') {
            const baseParts = this.skillDamageParts(skill, effRank);
            const dmgMult = Number(castSkillDef.branchDamageMult) > 0 ? Number(castSkillDef.branchDamageMult) : 1;
            const radiusMult = Number(castSkillDef.branchRadiusMult) > 0 ? Number(castSkillDef.branchRadiusMult) : 1;
            const parts = baseParts.map((part) => ({ ...part, amount: Math.max(1, Math.round(part.amount * dmgMult)) }));
            // B2 圣光裁断：命中后留下圣光残焰 DoT（复用怪物 burn 字段，holy 元素，不叠审判标记层）。
            const judge = skill.id === 'holy_bolt' && branch.id === 'holy_judge';
            const judgeDot = judge
                ? TUNING.status.holyJudge.dpsBase + effRank * TUNING.status.holyJudge.dpsPerRank : 0;
            const judgeDotDuration = judge ? TUNING.status.holyJudge.durationMs : 0;
            const shots = 1 + Math.floor(clamp(blessingQuery(run.blessings, 'projectile.count', { depth: run.depth }), 0, 3));
            const pierceBonus = Math.floor(clamp(blessingQuery(run.blessings, 'projectile.pierce', { depth: run.depth }), 0, 5));
            const baseAngle = Math.atan2(dir.y, dir.x);
            const speed = skill.speed || 430;
            for (let i = 0; i < shots; i++) {
                const angle = baseAngle + (shots > 1 ? (i - (shots - 1) / 2) * 0.14 : 0);
                const sx = Math.cos(angle);
                const sy = Math.sin(angle);
                this.spawnProjectile({
                    x: p.x + sx * 20,
                    y: p.y + sy * 20,
                    vx: sx * speed,
                    vy: sy * speed,
                    radius: (skill.radius || 8) * radiusMult,
                    parts: parts.map((part) => ({ ...part, amount: part.amount / shots })),
                    owner: 'player',
                    color: skill.color || '#ff7a3c',
                    ttl: 1.8,
                    pierce: (skill.pierce || 0) + pierceBonus,
                    splash: (skill.splash || 0) * radiusMult,
                    slow: skill.slow || 0,
                    slowDuration: skill.slowDuration || 0,
                    undeadMultiplier: skill.undeadMultiplier || 0,
                    dot: judgeDot,
                    dotDuration: judgeDotDuration,
                    sourceSkill: skill.id,
                });
            }
            // 释放音在所有成功分支汇合处统一播放，命中音仍由伤害结算负责。
        } else if (skill.type === 'nova') {
            const parts = this.skillDamageParts(skill, effRank);
            this.applyAoE(run, parts, p.x, p.y, skill.radius || 150, {
                slow: skill.slow,
                slowDuration: skill.slowDuration,
                source: skill.id,
            });
            this.effect('frost_nova', p.x, p.y, skill.color || '#7cc8ff', 1.8, skill.radius || 150);
        } else if (skill.type === 'beam') {
            const parts = this.skillDamageParts(skill, effRank);
            const range = skill.range || 420;
            const chainRange = skill.chainRange || 230;
            const maxHits = Math.max(1, (Number(skill.chains) || 0) + 1);
            const aimAngle = Math.atan2(dir.y, dir.x);
            // 主目标不再要求与瞄准线严格共线：射程内前方较大锥形范围选最近目标，
            // 近身目标放宽角度；这样雷链不必把怪物排成一条线才打得到。
            let primary = null;
            let primaryScore = Infinity;
            for (const m of run.monsters) {
                if (m.dead || m.hp <= 0) continue;
                const mx = m.x - p.x;
                const my = m.y - p.y;
                const distanceSq = mx * mx + my * my;
                const reach = range + (m.radius || 0);
                if (distanceSq > reach * reach) continue;
                const distance = Math.sqrt(distanceSq);
                const offset = angleDiff(Math.atan2(my, mx), aimAngle);
                const cone = distance <= 140 ? 1.25 : 0.85;
                if (offset > cone) continue;
                const score = distance * (1 + offset * 0.9);
                if (score < primaryScore) {
                    primaryScore = score;
                    primary = m;
                }
            }
            // 首次命中后按最近距离在 chainRange 内连续跳跃，不再要求同一直线。
            const targets = [];
            if (primary) {
                const hit = new Set([primary.id]);
                targets.push(primary);
                let from = primary;
                while (targets.length < maxHits) {
                    let next = null;
                    let best = chainRange * chainRange;
                    for (const m of run.monsters) {
                        if (m.dead || m.hp <= 0 || hit.has(m.id)) continue;
                        const mx = m.x - from.x;
                        const my = m.y - from.y;
                        const distanceSq = mx * mx + my * my;
                        if (distanceSq <= best) {
                            best = distanceSq;
                            next = m;
                        }
                    }
                    if (!next) break;
                    hit.add(next.id);
                    targets.push(next);
                    from = next;
                }
            }
            if (targets.length) {
                let last = { x: p.x, y: p.y };
                for (const target of targets) {
                    this.damageMonster(run, target, parts, { source: skill.id, undeadMultiplier: 0 });
                    this.effect('lightning', last.x, last.y, skill.color || '#ffe36e', 0.6, 0, 0, {
                        x2: target.x, y2: target.y,
                    });
                    last = target;
                }
            } else {
                this.effect('lightning', p.x, p.y, skill.color || '#ffe36e', 0.6, 0, 0, {
                    x2: p.x + dir.x * range, y2: p.y + dir.y * range,
                });
            }
        } else if (skill.type === 'blink') {
            const target = this.findBlinkTarget(run, dir, skill.distance || 230, true);
            this.effect('portal', p.x, p.y, skill.color || '#b68cff', 0.4, 30);
            p.x = target.x;
            p.y = target.y;
            this.effect('portal', p.x, p.y, skill.color || '#b68cff', 0.35, 30);
        } else if (skill.type === 'charge') {
            const chargeDistance = cast.assisted && cast.targetId
                ? Math.hypot(cast.point.x - p.x, cast.point.y - p.y) : skill.distance || 200;
            const target = this.findBlinkTarget(run, dir, chargeDistance);
            const parts = this.skillDamageParts(skill, effRank);
            this.effect('charge', p.x, p.y, skill.color || '#fff1b8', 0.3, 0, Math.atan2(dir.y, dir.x), {
                x2: target.x, y2: target.y,
            });
            p.x = target.x;
            p.y = target.y;
            for (const m of run.monsters) {
                if (m.dead) continue;
                const mx = m.x - p.x;
                const my = m.y - p.y;
                const reach = 95 + m.radius;
                if (mx * mx + my * my < reach * reach) {
                    this.damageMonster(run, m, parts, { source: skill.id });
                    m.stunUntil = Math.max(m.stunUntil, this.time + (skill.stun || 1000) * this.controlFactor(m));
                    this.effect('stun', m.x, m.y, '#ffe9a8', 0.5, 20);
                }
            }
        } else if (skill.type === 'aura') {
            const result = cycleAura(profile, run.stats.skillBonus || 0);
            if (!result.ok) {
                this.toast(result.reason, 'warn');
                return;
            }
            this.refreshStats(run);
            this.toast(`光环：${result.aura.name}（${result.aura.desc}）`, 'good');
            const auraSkill = cls.skills.find((s) => s.id === 'aura');
            const auraRank = Math.max(1, effectiveSkillRank(profile, run.stats, 'aura'));
            const auraMax = cls.basic.range * auraSkill.holyFire.maxBasicRangeMultiplier;
            const auraGrowth = clamp((auraRank - 1) / Math.max(1, auraSkill.maxRank - 1), 0, 1);
            const auraRadius = Math.min(auraMax, auraSkill.holyFire.radius + (auraMax - auraSkill.holyFire.radius) * auraGrowth);
            this.effect('holy_fire', p.x, p.y, result.aura.color, 0.85, auraRadius);
        } else if (skill.type === 'buff') {
            const mods = this.buffMods(skill, effRank, branch);
            this.addBuff(run, {
                id: skill.buff.id,
                name: skill.buff.name,
                duration: skill.buff.duration,
                mods,
                color: skill.color,
            });
            if (skill.buff.id === 'holy_shield') {
                this.effect('barrier', p.x, p.y, skill.color || '#ffe9a8', 0.9, 60);
            } else if (skill.buff.id === 'bloodlust') {
                this.effect('bloodlust', p.x, p.y, skill.color || '#ff4b3c', 0.85, 60);
            } else {
                this.effect('aura', p.x, p.y, skill.color || '#ffe9a8', 0.6, 55);
            }
        } else if (skill.type === 'summon') {
            this.summon(run, skill, effRank, branch);
        } else if (skill.type === 'whirlwind') {
            const parts = this.skillDamageParts(skill, effRank);
            p.whirlwind = {
                until: this.time + (skill.duration || 1600),
                nextTick: this.time,
                tick: skill.tick || 240,
                radius: skill.radius || 92,
                parts,
                skillId: skill.id,
            };
            this.effect('whirl', p.x, p.y, skill.color || '#ff6b4a', 0.5, skill.radius || 92);
        } else if (skill.type === 'shout') {
            for (const m of run.monsters) {
                if (m.dead) continue;
                if (dist(p, m) > (skill.radius || 180) + m.radius) continue;
                m.stunUntil = Math.max(m.stunUntil, this.time + (skill.stun || 1500) * this.controlFactor(m));
                m.weakenUntil = Math.max(m.weakenUntil, this.time + (skill.weakenDuration || 4000));
                m.weakenAmount = Math.max(m.weakenAmount, skill.weaken || 0.2);
                this.effect('stun', m.x, m.y, skill.color || '#ffb08a', 0.4, 16);
            }
            this.effect('shout', p.x, p.y, skill.color || '#ffb08a', 0.55, skill.radius || 180);
        } else if (skill.type === 'ground') {
            const parts = this.skillDamageParts(skill, effRank);
            const tx = cast.point.x;
            const ty = cast.point.y;
            const radius = skill.radius || 80;
            this.applyAoE(run, parts, tx, ty, radius, { source: skill.id });
            if (skill.root || skill.dot) {
                for (const m of run.monsters) {
                    if (m.dead) continue;
                    const reach = radius + m.radius;
                    const mx = m.x - tx;
                    const my = m.y - ty;
                    if (mx * mx + my * my > reach * reach) continue;
                    if (skill.root) m.rootUntil = Math.max(m.rootUntil, this.time + skill.root * this.controlFactor(m));
                    if (skill.dot) { m.burn = { dps: skill.dot, until: this.time + (skill.dotDuration || 3000), element: 'physical' }; m.burnAccum = 0; m.burnFloatTimer = 0; }
                }
            }
            this.effect(skill.id === 'lava_burst' ? 'magma_burst' : 'thorns', tx, ty, skill.color || '#ff7a3c', 2.0, radius);
        }
        this.sfx?.playSkill?.(profile.classId, skill.id);
        this.emitTest('game:skill', { id: skill.id, rank, time: this.time });
        this.notify();
    }

    buffMods(skill, rank, branch) {
        const id = skill.buff.id;
        if (id === 'frenzy') {
            return [
                { stat: 'attackSpeed', value: 20 + rank * 2 },
                { stat: 'moveSpeed', value: 8 + rank * 0.6 },
                { stat: 'damagePercent', value: 14 + rank * 2 },
            ];
        }
        if (id === 'bloodlust') {
            const crit = 14 + rank * 2;
            const dmg = 22 + rank * 2;
            // B2 嗜血转化：一半暴击几率转为生命偷取，伤害加成与时长不变。
            if (branch?.id === 'blood_bargain') {
                const half = Math.round(crit / 2);
                return [
                    { stat: 'critChance', value: half },
                    { stat: 'lifesteal', value: half },
                    { stat: 'damagePercent', value: dmg },
                ];
            }
            return [
                { stat: 'critChance', value: crit },
                { stat: 'damagePercent', value: dmg },
            ];
        }
        if (id === 'holy_shield') {
            return [
                { stat: 'defensePercent', value: 80 + rank * 10 },
                { stat: 'blockChance', value: 14 + rank * 1.2 },
            ];
        }
        return (skill.buff.mods || []).map((m) => ({ stat: m.stat, value: m.value }));
    }

    addBuff(run, buff) {
        const existing = run.player.buffs.findIndex((b) => b.id === buff.id);
        const entry = {
            id: buff.id,
            name: buff.name,
            color: buff.color,
            mods: buff.mods,
            until: this.time + buff.duration,
            duration: buff.duration,
        };
        if (existing >= 0) run.player.buffs[existing] = entry;
        else run.player.buffs.push(entry);
        this.refreshStats(run);
        if (!buff.silent) this.toast(`${buff.name} 生效（${Math.round(buff.duration / 1000)} 秒）`, 'good');
    }

    updateBuffs(run, dt) {
        const p = run.player;
        const before = p.buffs.length;
        compactInPlace(p.buffs, (b) => b.until > this.time);
        if (p.buffs.length !== before) this.refreshStats(run);
        if (p.smiteMark && this.time >= p.smiteMark.until) p.smiteMark = null;
    }

    /* ------------------------------------------------------------------ */
    /* 技能分支：持续引导 / 脱手区域 / 位移路径 / 开关被动                   */
    /* ------------------------------------------------------------------ */

    /** 进入某技能分支释放：按 skill.id 取分支定义，纯 original 回退旧分支。 */
    activeBranchForSkill(skill) {
        const run = this.world.run;
        const profile = this.world.profile;
        return resolveBranch(profile, run, skill.id) || { id: DEFAULT_BRANCH_ID };
    }

    /**
     * 某技能槽位当前是否为「按住引导 / 持续位移」分支（地狱火引导、球状闪现）。
     * 触屏技能按钮按下前据此决定：按下即开始引导并保持 held，抬起结束；普通技能仍松开释放。
     */
    isChannelSkillIndex(index) {
        const w = this.world;
        const run = w?.run;
        if (!run) return false;
        const cls = getClass(w.profile.classId);
        const skill = cls?.skills?.[index];
        if (!skill) return false;
        const branch = this.activeBranchForSkill(skill);
        return (skill.id === 'fireball' && branch.id === 'inferno')
            || (skill.id === 'chain_lightning' && branch.id === 'orb_flash');
    }

    /** 当前是否正在引导地狱火（按住持续施法通道）。 */
    infernoChannel(run) {
        const p = run?.player;
        return Array.isArray(p?.channels) ? p.channels.find((c) => c.kind === 'inferno') || null : null;
    }

    /** 当前是否正在球状闪现（按住位移通道）。 */
    orbFlashChannel(run) {
        const p = run?.player;
        return Array.isArray(p?.channels) ? p.channels.find((c) => c.kind === 'orb_flash') || null : null;
    }

    /**
     * 持续型技能推进（地狱火/球状闪现）。
     * 地狱火为按住引导：松手、法力耗尽、脱控（眩晕/定身/死亡）、时长上限或再次按下时结束。
     */
    updateSkillChannels(run, dt) {
        const p = run.player;
        if (!p.channels) return;
        for (const channel of [...p.channels]) {
            if (p.dead || (p.stunUntil && this.time < p.stunUntil) || (p.rootUntil && this.time < p.rootUntil)) {
                combatLog('[GM] endChannel', channel.id, 'control');
                this.endChannel(run, channel.id);
                continue;
            }
            if (channel.kind === 'inferno') {
                // 按住引导：按住期间持续，松手/空蓝/脱控结束；held 以当前帧采样为准，不依赖建通道时的快照。
                const held = run.skillHeld?.[channel.skillIndex] !== false;
                if (!held) {
                    combatLog('[GM] endChannel', channel.id, 'inferno_release');
                    this.endChannel(run, channel.id);
                    continue;
                }
                // 引导期间每秒按最大蓝量比例耗蓝。
                const drainRatio = TUNING.passive.infernoManaPerSecRatio;
                p.mana -= (run.stats.maxMana || 30) * drainRatio * (dt / 1000);
                if (this.time >= (channel.nextTick || 0)) this.tickInferno(run, channel, dt);
            } else if (channel.kind === 'orb_flash') {
                // 按住位移：松开技能即结束；持续按最大蓝量比例耗蓝。
                const held = run.skillHeld?.[channel.skillIndex] !== false;
                if (!held) {
                    combatLog('[GM] endChannel', channel.id, 'orb_release', run.skillHeld);
                    this.endChannel(run, channel.id);
                    continue;
                }
                p.mana -= (run.stats.maxMana || 30) * TUNING.passive.orbFlashManaPerSecRatio * (dt / 1000);
                this.updateOrbFlash(run, channel, dt);
            }
            if (p.mana <= 0) {
                p.mana = 0;
                combatLog('[GM] endChannel', channel.id, 'mana');
                this.endChannel(run, channel.id);
            }
            // 引导技能不再受单次时长上限约束：按住即持续，直到抬手、法力耗尽、脱控（晕/定/死亡）或再次按下取消。
        }
    }

    beginChannel(run, entry) {
        const p = run.player;
        if (!Array.isArray(p.channels)) p.channels = [];
        p.channels.push({ until: 0, ...entry });
    }

    endChannel(run, channelId) {
        const p = run.player;
        if (!p) return;
        if (!Array.isArray(p.channels)) return;
        if (!Array.isArray(p.buffs)) p.buffs = [];
        if (!p.skillCd || typeof p.skillCd !== 'object') p.skillCd = {};
        p.channels = p.channels.filter((c) => c.id !== channelId);
        if (channelId === 'inferno') {
            // 引导结束移除全抗/减速增益；旧 holy_shield 等其它 buff 不受影响。
            run.player.buffs = run.player.buffs.filter((b) => b.id !== 'inferno');
            // 通道结束后再给一段短冷却，按下时不压常规冷却。
            p.skillCd['fireball'] = Math.max(p.skillCd['fireball'] || 0, this.time + TUNING.passive.infernoPostChannelCdMs);
            this.refreshStats(run);
        }
        if (channelId === 'orb_flash') {
            // 球状闪现结束后再给短冷却；通道期间不压常规冷却。
            p.skillCd['chain_lightning'] = Math.max(p.skillCd['chain_lightning'] || 0, this.time + TUNING.passive.orbFlashPostChannelCdMs);
            // 取消/释放落地：落点若压墙或出界，回退到最近可站立空地，保证玩家落回地图内正确位置。
            const open = this.findOpenPointNear(run.map, p.x, p.y, p.radius);
            if (open) { p.x = open.x; p.y = open.y; }
        }
    }

    /** 地狱火：按住引导的锥形短 tick 灼烧；引导期间全抗/防御提升、自身强减速。 */
    tickInferno(run, channel, dt) {
        const p = run.player;
        const rank = Math.max(1, effectiveSkillRank(this.world.profile, run.stats, 'fireball'));
        const tick = channel.tick || TUNING.passive.infernoTickMs;
        channel.nextTick = this.time + tick;
        const parts = this.skillDamageParts({
            element: 'fire', base: 8 + rank * 3, perRank: 3, levelScale: 0.6, weaponScale: 0,
        }, rank);
        const coneHalf = TUNING.passive.infernoConeHalfDeg * Math.PI / 180;
        const range = channel.range || (TUNING.passive.infernoRangeBase + TUNING.passive.infernoRangePerRank * rank);
        const baseAngle = Math.atan2(p.facing.y || p.facingDir?.y || 0, p.facing.x || p.facingDir?.x || 1);
        for (const m of run.monsters) {
            if (m.dead) continue;
            const dx = m.x - p.x;
            const dy = m.y - p.y;
            const d = Math.hypot(dx, dy);
            if (d > range + m.radius) continue;
            const a = Math.atan2(dy, dx);
            if (angleDiff(a, baseAngle) > coneHalf) continue;
            // 直接灼烧伤害走标准飘字/命中反馈；不再用 quiet 压掉跳字，否则只剩燃烧 DoT 在跳数字。
            this.damageMonster(run, m, parts, { source: 'inferno' });
            m.slowUntil = Math.max(m.slowUntil, this.time + tick * 2);
            m.slowAmount = Math.max(m.slowAmount || 0, 0.45);
        }
        // 引导增益：全抗 + 防御；按 tick 静默刷新，结束时一并移除。
        this.addBuff(run, {
            id: 'inferno', name: '地狱火引导', duration: tick * 2,
            mods: [{ stat: 'allRes', value: 18 + rank * 2 }, { stat: 'defensePercent', value: 10 + rank }],
            color: '#ff7a3c', silent: true,
        });
        // 引导期间自身强减速（玩家侧慢，不占用移速词条上限）。
        this.applyPlayerSlow(run, TUNING.passive.infernoSlowAmount, tick * 2);
        // 锥形伤害区域：与上方判定一致（朝向 baseAngle、射程 range、半角 coneHalf），
        // 不再画周身火圈，避免误导玩家以为周身都能灼烧。
        this.effect('inferno_cone', p.x, p.y, '#ff7a3c', tick / 1000, range, baseAngle, { coneHalf });
    }

    /** 暴风雪：脱手指定区域，多波伤害+减速，累计 3 波冻结。 */
    spawnBlizzard(run, skill, rank, x, y) {
        const radius = skill.radius || 96;
        const waves = 3;
        const parts = this.skillDamageParts(skill, rank);
        run.telegraphs = run.telegraphs || [];
        run.telegraphs.push({
            type: 'blizzard', x, y, radius, waves, wave: 0,
            nextWave: this.time + 500, parts, shardAcc: 0,
        });
        // 地面碎裂冰花层：覆盖目标区域，持续整个暴风雪周期；冰片坠落由 updateBlizzard 按间隔撒落。
        this.effect('blizzard_ground', x, y, '#7cc8ff', 2.1, radius);
    }

    /** 在暴风雪区域圆盘内随机落点一片坠落冰片（均匀分布，避免堆在圆心）。 */
    dropBlizzardShard(run, t) {
        const ang = Math.random() * Math.PI * 2;
        const dist = t.radius * Math.sqrt(Math.random());
        const sx = t.x + Math.cos(ang) * dist;
        const sy = t.y + Math.sin(ang) * dist;
        this.effect('ice_shard', sx, sy, '#bfeaff', 0.45, 18, ang, { seed: Math.random() * 6.28 });
    }

    updateBlizzard(run, dt) {
        if (!Array.isArray(run.telegraphs)) return;
        for (const t of [...run.telegraphs]) {
            if (t.type !== 'blizzard') continue;
            // 持续期间按固定间隔从天上往区域内撒冰片，不绑定伤害波次节奏。
            t.shardAcc = (t.shardAcc || 0) + dt;
            const shardEvery = 130;
            while (t.shardAcc >= shardEvery) {
                t.shardAcc -= shardEvery;
                this.dropBlizzardShard(run, t);
            }
            if (this.time < t.nextWave) continue;
            t.wave += 1;
            t.nextWave = this.time + 700;
            this.applyAoE(run, t.parts, t.x, t.y, t.radius, { source: 'blizzard' });
            for (const m of run.monsters) {
                if (m.dead) continue;
                if (dist(m, t) > t.radius + m.radius) continue;
                m.slowUntil = Math.max(m.slowUntil, this.time + 900);
                m.slowAmount = Math.max(m.slowAmount || 0, 0.35);
                if (t.wave >= t.waves) {
                    m.rootUntil = Math.max(m.rootUntil, this.time + 800 * this.controlFactor(m));
                }
            }
            // 伤害波次额外集中几片冰片，并续铺一层地面冰花。
            for (let k = 0; k < 4; k++) this.dropBlizzardShard(run, t);
            this.effect('blizzard_ground', t.x, t.y, '#7cc8ff', 1.0, t.radius);
            if (t.wave >= t.waves) run.telegraphs = run.telegraphs.filter((g) => g !== t);
        }
    }

    /** 球状闪现：闪电球高速位移，路径持续闪电伤害，按最大蓝量百分比扣蓝、随时间成长。 */
    beginOrbFlash(run, skill, rank, dir, skillIndex) {
        const p = run.player;
        const tick = TUNING.passive.orbFlashTickMs;
        // 飞行速度固定为玩家基础移动速度的倍数，不随等级/装备移速加成变化。
        const speed = TUNING.player.moveSpeed * TUNING.passive.orbFlashSpeedMultiplier;
        const startAngle = Math.atan2(dir.y || 0, dir.x || 1);
        this.beginChannel(run, {
            id: 'orb_flash', kind: 'orb_flash', skillIndex,
            dir, speed, rank,
            angle: startAngle, targetAngle: startAngle,
            until: this.time + TUNING.passive.orbFlashMaxChannelMs,
            nextTick: this.time, tick,
            stack: 0, stackNextAt: this.time + TUNING.passive.orbFlashStackEveryMs,
            trail: [{ x: p.x, y: p.y }], hits: [],
        });
        this.effect('portal', p.x, p.y, '#b68cff', 0.35, 26);
    }

    updateOrbFlash(run, channel, dt) {
        const p = run.player;
        const passive = TUNING.passive;
        // 1) 转向：移动输入只给目标朝向，不增减速度；无输入时保持当前朝向。
        const input = p.moveDir || p.facing;
        if (input && (input.x || input.y)) {
            channel.targetAngle = Math.atan2(input.y, input.x);
        }
        const maxStep = passive.orbFlashTurnRate * (dt / 1000);
        channel.angle = turnAngleToward(channel.angle, channel.targetAngle, maxStep);
        channel.dir = { x: Math.cos(channel.angle), y: Math.sin(channel.angle) };

        // 2) 穿墙位移：忽略墙体阻挡，恒定沿方向推进；仅 clamp 地图边界，结束时由 endChannel 校正落点到空地。
        const step = channel.speed * (dt / 1000);
        const maxX = MAP_W * TILE - p.radius;
        const maxY = MAP_H * TILE - p.radius;
        p.x = clamp(p.x + channel.dir.x * step, p.radius, maxX);
        p.y = clamp(p.y + channel.dir.y * step, p.radius, maxY);
        p.facing = channel.dir;

        // 3) 轨迹留点，供渲染层连成闪电线。
        channel.trail.push({ x: p.x, y: p.y });
        const trailMax = passive.orbFlashTrailMax;
        while (channel.trail.length > trailMax) channel.trail.shift();

        // 4) 伤害按 tick 高频结算；叠层成长走独立较慢的节奏，避免高频直接滚出爆表伤害。
        if (this.time >= (channel.stackNextAt || 0)) {
            channel.stack = (channel.stack || 0) + 1;
            channel.stackNextAt = this.time + passive.orbFlashStackEveryMs;
        }
        if (this.time >= (channel.nextTick || 0)) {
            channel.nextTick = this.time + (channel.tick || passive.orbFlashTickMs);
            const radius = 70;
            const bonus = (channel.stack - 1) * passive.orbFlashDamagePerStack;
            const parts = [{ amount: 10 + channel.rank * 4 + bonus, element: 'light' }];
            this.applyAoE(run, parts, p.x, p.y, radius, { source: 'orb_flash' });
            // 记录本次命中的怪，供渲染层在球与怪、怪与怪之间连线。
            channel.hits = [];
            for (const m of run.monsters) {
                if (m.dead) continue;
                const dx = m.x - p.x;
                const dy = m.y - p.y;
                if (dx * dx + dy * dy > (radius + m.radius) * (radius + m.radius)) continue;
                channel.hits.push({ id: m.id, x: m.x, y: m.y });
            }
            this.effect('spark', p.x, p.y, '#ffe36e', 0.2, 20);
        }
    }

    /* 圣骑分支：圣光锤环绕 / 元素光环 / 惩戒冲锋 / 祝福之剑。 */

    /** 圣光护卫：召唤环绕自身的圣光锤，触碰造成圣光伤害并叠加减伤，数量随等级。 */
    summonHolyHammers(run, skill, rank) {
        const p = run.player;
        const count = Math.min(5, 2 + Math.floor(rank / 3));
        run.allies = run.allies.filter((a) => a.type !== 'holy_hammer');
        for (let i = 0; i < count; i++) {
            const angle = (Math.PI * 2 * i) / count;
            const orbitRadius = 72;
            run.allies.push({
                id: uid('holy_hammer'),
                type: 'holy_hammer',
                angle,
                orbitRadius,
                orbitSpeed: 0.004 + rank * 0.0004,
                x: p.x + Math.cos(angle) * orbitRadius,
                y: p.y + Math.sin(angle) * orbitRadius,
                radius: 8,
                hp: 999999,
                maxHp: 999999,
                damage: 8 + rank * 4,
                until: this.time + 20000,
                touchCd: 0,
                stacks: 0,
                facing: 1,
            });
        }
        this.effect('summon', p.x, p.y, '#ffe9a8', 0.6, 60);
    }

    /** 三元素光环元数据：id → 名称/主题色（fire 圣火保持火焰，cold 圣冰，light 圣电）。 */
    elementAuraMeta(id) {
        const map = {
            fire: { name: '圣火光环', color: '#ffaf50' },
            cold: { name: '圣冰光环', color: '#7cc8ff' },
            light: { name: '圣电光环', color: '#ffe36e' },
        };
        return map[id] || null;
    }

    /** 元素光环：三元素循环，光环伤害提高，普攻附加对应元素伤害。 */
    cycleElementalAura(profile, rank) {
        const order = ['fire', 'cold', 'light'];
        const current = profile.auraId && order.includes(profile.auraId) ? profile.auraId : order[0];
        const next = order[(order.indexOf(current) + 1) % order.length];
        profile.auraId = next;
        const meta = this.elementAuraMeta(next);
        return { id: next, name: meta.name, color: meta.color, rank };
    }

    /** 按当前元素光环发出对应周身光圈特效；圣火沿用既有火焰圈。 */
    spawnElementAuraFx(x, y, element, radius) {
        if (element === 'cold') this.effect('aura_cold', x, y, '#7cc8ff', 1.4, radius);
        else if (element === 'light') this.effect('aura_light', x, y, '#ffe36e', 1.4, radius);
        else this.effect('holy_fire', x, y, '#ffaf50', 1.4, radius);
    }

    /** 惩戒冲锋：强化下一次攻击，落地圣光锤击晕、对亡灵翻倍，按伤害转化临时护盾。 */
    /** 惩戒冲锋（蓄力标记）：按下先挂"下次攻击"标记，不立即冲锋；标记期内下次攻击命中范围内敌人才冲过去砸击。 */
    castSmiteCharge(run, skill, rank, dir) {
        const p = run.player;
        const duration = 3000;
        p.smiteMark = {
            until: this.time + duration,
            dir: { x: dir.x, y: dir.y },
            rank,
        };
        this.effect('barrier', p.x, p.y, skill.color || '#ffe9a8', duration / 1000, 40);
        this.toast('惩戒冲锋已蓄力：下次攻击冲向敌人', 'good');
    }

    /** 标记期内下次攻击的范围内最近敌人（冲锋目标）。 */
    nearestSmiteTarget(run, range) {
        const p = run.player;
        let closest = null;
        let best = Infinity;
        for (const m of run.monsters) {
            if (m.dead || m.hp <= 0) continue;
            const dx = m.x - p.x;
            const dy = m.y - p.y;
            const dSq = dx * dx + dy * dy;
            if (dSq > range * range || dSq >= best) continue;
            if (!hasLineOfSight(run.map, p.x, p.y, m.x, m.y)) continue;
            closest = m;
            best = dSq;
        }
        return closest;
    }

    /** 冲锋交付：位移到目标身边，AoE 砸击 + 眩晕，按伤害转化临时护盾。 */
    deliverSmiteCharge(run, mark, target) {
        const p = run.player;
        const cls = getClass(this.world.profile.classId);
        const skill = cls.skills.find((s) => s.id === 'charge')
            || { color: '#fff1b8', distance: 205, weaponScale: 1.5, base: 10, perRank: 5 };
        const parts = this.skillDamageParts(skill, mark.rank);
        const dx = target.x - p.x;
        const dy = target.y - p.y;
        const dir = (dx || dy) ? norm(dx, dy) : p.facing;
        const open = this.findOpenPointNear(run.map, target.x, target.y, p.radius) || { x: target.x, y: target.y };
        p.x = open.x;
        p.y = open.y;
        this.effect('charge', p.x, p.y, skill.color || '#fff1b8', 0.3, 0, Math.atan2(dir.y, dir.x), {
            x2: target.x, y2: target.y,
        });
        let absorbed = 0;
        for (const m of run.monsters) {
            if (m.dead) continue;
            if (dist(p, m) > 100 + m.radius) continue;
            this.damageMonster(run, m, parts, { source: 'smite_charge' });
            m.stunUntil = Math.max(m.stunUntil, this.time + (1200 + mark.rank * 60) * this.controlFactor(m));
            absorbed += Math.max(1, Math.round(parts[0]?.amount || 6));
            this.effect('stun', m.x, m.y, '#ffe9a8', 0.5, 20);
        }
        // 按伤害转化临时护盾（祝福灰盾复用）。
        const shieldGain = Math.min(120 + mark.rank * 10, absorbed);
        const added = this.addShield(run, 'skill', shieldGain);
        if (added > 0) {
            p.blessingShieldUntil = Math.max(p.blessingShieldUntil || 0, this.time + 8000);
            this.effect('barrier', p.x, p.y, '#ffe9a8', 0.9, 60);
        }
    }

    /** 祝福之剑：开关持续生效，普攻双次结算；生命移除仅祝福之剑触发，不参与吸血/暴击。 */
    toggleBlessedBlade(run, skill, rank) {
        const p = run.player;
        const active = p.buffs.some((b) => b.id === 'blessed_blade');
        if (active) {
            p.buffs = p.buffs.filter((b) => b.id !== 'blessed_blade');
            this.refreshStats(run);
            this.toast('祝福之剑已关闭', 'info');
            return;
        }
        this.addBuff(run, {
            id: 'blessed_blade', name: '祝福之剑', duration: Number.POSITIVE_INFINITY,
            mods: [],
            color: '#ffe9a8',
            silent: true,
        });
        this.toast('祝福之剑已开启：双剑连击，按目标最大生命比例造成生命移除', 'good');
    }

    /** 奥能冲击：推开周围敌人并降低其全元素抗性（易伤辅助）。 */
    castArcaneShockwave(run, skill, rank) {
        const p = run.player;
        const radius = skill.radius || 150;
        const parts = this.skillDamageParts({
            element: 'magic', base: 6 + rank * 3, perRank: 3, levelScale: 0.5, weaponScale: 0,
        }, rank);
        const pushDist = 110 + rank * 8;
        const resistDrop = 6 + rank * 1.5;
        for (const m of run.monsters) {
            if (m.dead) continue;
            const d = dist(p, m);
            if (d > radius + m.radius) continue;
            // Boss 只保留减抗、不退位；普通怪沿远离方向推到可站立点（防穿墙/出界/NaN）。
            if (!m.isBoss) {
                const push = norm(m.x - p.x, m.y - p.y);
                const res = moveCircle(run.map, m.x, m.y, push.x * pushDist, push.y * pushDist, m.radius);
                m.x = res.x;
                m.y = res.y;
            }
            this.damageMonster(run, m, parts, { source: 'arcane_shockwave' });
            // 临时全元素减抗（带时效），不改动怪物基础抗性。
            m.vuln = m.vuln || {};
            m.vuln.until = this.time + 4000;
            for (const el of ['fire', 'cold', 'light', 'poison']) {
                m.vuln[el] = Math.max(-50, (m.vuln[el] || 0) - resistDrop);
            }
            this.effect('stun', m.x, m.y, '#b68cff', 0.3, 18);
        }
        this.effect('nova', p.x, p.y, '#b68cff', 0.55, radius);
    }

    /** 奥能冲击等临时减抗：未过期返回对应元素减抗，过期视为 0。 */
    vulnResist(m, element) {
        return calcVulnResist(m, element, this.time);
    }

    /* 狂战分支：双刃剑开关 / 狂战斧被动分裂 / 伤害转化怒吼 / 武器掌握暴击二次判定。 */

    /** 双刃剑：开关持续耗血，每次攻击按最大生命比例附加物理伤害；不致死。 */
    toggleDoubleEdge(run, skill, rank) {
        const p = run.player;
        const active = p.buffs.some((b) => b.id === 'double_edge');
        if (active) {
            p.buffs = p.buffs.filter((b) => b.id !== 'double_edge');
            this.refreshStats(run);
            this.toast('双刃剑已关闭', 'info');
            return;
        }
        this.addBuff(run, {
            id: 'double_edge', name: '双刃剑', duration: Number.POSITIVE_INFINITY,
            mods: [{ stat: 'damagePercent', value: 18 + rank * 2 }],
            color: '#ff6b4a',
        });
        this.toast('双刃剑已开启：提高伤害，每次普攻挥击附加伤害并自损最大生命 4%（每次挥击只扣一次，不致死）', 'good');
    }

    /** 狂战斧被动分裂：以玩家为顶点、朝普攻方向的扇形分裂物理伤害（无目标上限，可被护甲减免）。 */
    splitDamageAround(run, baseAmount, rank, dirAngle, hitIds = null) {
        const p = run.player;
        const cfg = TUNING.passive;
        const cls = getClass(this.world.profile.classId);
        const basicRange = Number(cls?.basic?.range) || 70;
        const radius = basicRange + cfg.axeSplitRadius + rank * cfg.axeSplitRadiusPerRank;
        const arcDeg = Math.max(1, Number(cfg.axeSplitArcDeg) || 110);
        const halfArc = (arcDeg * Math.PI / 180) / 2;
        const center = Number.isFinite(dirAngle) ? dirAngle : Math.atan2(p.facing?.y || 0, p.facing?.x || 1);
        const exclude = hitIds || new Set();
        const mult = cfg.axeSplitDamageMult;
        for (const m of run.monsters) {
            if (m.dead || exclude.has(m.id)) continue;
            const dx = m.x - p.x;
            const dy = m.y - p.y;
            const d = Math.hypot(dx, dy);
            if (d > radius + (m.radius || 0)) continue;
            if (d > 0.001) {
                const off = angleDiff(Math.atan2(dy, dx), center);
                const edge = Math.asin(Math.min(1, (m.radius || 0) / d));
                if (off > halfArc + edge) continue;
            }
            this.damageMonster(run, m, [{ amount: Math.max(1, Math.round(baseAmount * mult)), element: 'physical' }], { source: 'battle_axe_split' });
        }
        // 狂战斧扇形表现：以玩家为起点、沿普攻方向展开。
        this.effect('axe_sweep', p.x, p.y, '#ffffff', 0.36, radius, center, { length: radius, arc: arcDeg * Math.PI / 180 });
    }

    /** 伤害转化：持续 Buff，防御归零，普攻按目标抗性转最优伤害类型，最终伤害翻倍。 */
    toggleDamageConvert(run, skill, rank) {
        const p = run.player;
        const active = p.buffs.some((b) => b.id === 'damage_convert');
        if (active) {
            p.buffs = p.buffs.filter((b) => b.id !== 'damage_convert');
            this.refreshStats(run);
            this.toast('伤害转化已关闭', 'info');
            return;
        }
        this.addBuff(run, {
            id: 'damage_convert', name: '伤害转化', duration: Number.POSITIVE_INFINITY,
            mods: [],
            color: '#ffb08a',
        });
        this.toast('伤害转化已开启：防御归零，最终伤害提升；每次普攻命中消耗最大法力 4%，蓝尽自动关闭', 'good');
    }

    /* 德鲁伊分支：巨熊召唤与持久化装备 / 野性狂暴 / 狼人变形 / 自然精灵。 */

    /** 读取巨熊持久化装备（档案层）；缺失槽位返回 null。 */
    bearEquipment() {
        const profile = this.world.profile;
        return profile?.bearEquipment || { weapon: null, armor: null, boots: null };
    }

    /** 汇总熊三件套词条：武器加伤害、护甲折生命、靴子加移速与生命。 */
    bearEquipmentBonuses() {
        const eq = this.bearEquipment();
        const out = { flatDamage: 0, damagePct: 0, lifeFlat: 0, lifePct: 0, moveSpeed: 0 };
        for (const slot of ['weapon', 'armor', 'boots']) {
            const item = eq[slot];
            if (!item || isItemBroken(item)) continue;
            const mods = itemStats(item);
            const num = (k) => Number(mods[k]) || 0;
            if (slot === 'weapon') {
                if (Array.isArray(item.baseDamage)) {
                    out.flatDamage += Math.round((item.baseDamage[0] + item.baseDamage[1]) / 2);
                }
                out.damagePct += num('enhancedDamage') + num('damagePercent');
            } else if (slot === 'armor') {
                out.lifeFlat += (item.baseDefense || 0) * 2 + num('life');
                out.lifePct += num('enhancedDefense') + num('lifePercent');
            } else if (slot === 'boots') {
                out.moveSpeed += num('moveSpeed');
                out.lifeFlat += num('life');
                out.lifePct += num('lifePercent');
            }
        }
        return out;
    }

    /** 召唤巨熊：自主索敌，残血回撤；死亡进入 30 秒冷却，再次使用召回并回 30% 生命。 */
    summonBear(run, skill, rank) {
        const p = run.player;
        const bear = run.allies.find((a) => a.type === 'bear' && a.hp > 0);
        const bearCtx = { depth: run.depth, hpRatio: p.hp / Math.max(1, run.stats.maxLife) };
        const bearLifeMult = 1 + blessingQuery(run.blessings, 'summon.bearLife', bearCtx) / 100;
        const bearDmgMult = 1 + blessingQuery(run.blessings, 'summon.bearDamage', bearCtx) / 100;
        if (bear) {
            // 召回：回到玩家身边并按召回比例回血。
            const recallRatio = 0.30 + blessingQuery(run.blessings, 'summon.bearRecall', bearCtx) / 100;
            bear.hp = Math.min(bear.maxHp, bear.hp + Math.round(bear.maxHp * recallRatio));
            bear.x = p.x - 30;
            bear.y = p.y;
            bear.dead = false;
            run.bearDeadAt = 0;
            this.effect('summon', p.x, p.y, '#c98a5a', 0.6, 60);
            return;
        }
        // 死亡冷却：冷却内不能重新召唤或召回。
        const deathCd = TUNING.passive.druidBearDeathCd || 30000;
        if (run.bearDeadAt && this.time < run.bearDeadAt + deathCd) {
            const remain = Math.ceil((run.bearDeadAt + deathCd - this.time) / 1000);
            this.toast(`巨熊尚未重返，还需 ${remain} 秒`, 'warn');
            return;
        }
        const eq = this.bearEquipmentBonuses();
        const baseHp = Math.round(
            ((160 + rank * 30 + this.world.profile.level * 18) * bearLifeMult + eq.lifeFlat)
                * (1 + eq.lifePct / 100),
        );
        const baseDamage = Math.round(
            ((14 + rank * 6 + this.world.profile.level * 2.2) * bearDmgMult + eq.flatDamage)
                * (1 + eq.damagePct / 100),
        );
        const bearSpeed = Math.round(165 * (1 + eq.moveSpeed / 100));
        run.allies.push({
            id: uid('bear'),
            type: 'bear',
            formationSlot: 0,
            x: p.x - 34,
            y: p.y,
            radius: 18,
            hp: baseHp,
            maxHp: baseHp,
            damage: baseDamage,
            speed: bearSpeed,
            attackCd: 900,
            attackTimer: 0,
            // 巨熊为持久伙伴：不随时间回收，直到死亡才进入 30 秒召回冷却。
            persistent: true,
            until: Number.POSITIVE_INFINITY,
            facing: 1,
            dead: false,
        });
        run.bearDeadAt = 0;
        this.effect('summon', p.x, p.y, '#c98a5a', 0.7, 70);
    }

    /** 野性狂暴：自身 Buff，提高召唤物攻击速度（变形后对自身也生效）。 */
    castFeralRage(run, skill, rank) {
        const p = run.player;
        this.addBuff(run, {
            id: 'feral_rage', name: '野性狂暴', duration: 12000,
            mods: [{ stat: 'attackSpeed', value: 100 + rank * 2 }],
            color: '#7fe06e',
        });
        // 施法幻影：狼人模型在身前浮现，半透明橙红、放大后淡出（3D 渲染层负责表现）。
        run.castPhantoms = run.castPhantoms || [];
        run.castPhantoms.push({
            id: uid('phantom'), kind: 'werewolf',
            x: p.x, y: p.y, dir: { x: p.facing?.x ?? 1, y: p.facing?.y ?? 0 },
            bornAt: this.time, duration: 900,
        });
    }

    /** 狼人变形：提升最大生命与吸血，攻击叠加撕裂伤口 DoT。 */
    toggleWerewolf(run, skill, rank) {
        const p = run.player;
        const active = p.buffs.some((b) => b.id === 'werewolf_form');
        if (active) {
            p.buffs = p.buffs.filter((b) => b.id !== 'werewolf_form');
            this.refreshStats(run);
            this.toast('已解除狼人变形', 'info');
            return;
        }
        this.addBuff(run, {
            id: 'werewolf_form', name: '狼人变形', duration: Number.POSITIVE_INFINITY,
            mods: [
                { stat: 'lifePercent', value: 12 + rank * 2 },
                { stat: 'lifesteal', value: 6 + rank },
            ],
            color: '#7fe06e',
        });
        this.toast('狼人变形：生命与吸血提升，攻击叠加撕裂伤口', 'good');
    }

    /** 自然精灵：跟随自身的精灵，阶段性治疗低生命目标，提高自身与召唤物移速。 */
    summonNatureSpirit(run, skill, rank) {
        const p = run.player;
        run.allies = run.allies.filter((a) => a.type !== 'spirit');
        run.allies.push({
            id: uid('spirit'),
            type: 'spirit',
            x: p.x + 30,
            y: p.y,
            radius: 12,
            until: this.time + (skill.duration || 20000),
            healCd: 0,
            healAmount: 6 + rank * 2,
            speed: 120,
            facing: 1,
        });
        this.addBuff(run, {
            id: 'nature_spirit', name: '自然精灵', duration: skill.duration || 20000,
            mods: [{ stat: 'moveSpeed', value: 6 + rank }],
            color: '#c9ffb8',
        });
        this.effect('summon', p.x, p.y, '#c9ffb8', 0.7, 60);
    }

    summon(run, skill, rank, branch) {
        const p = run.player;
        const summonCtx = { depth: run.depth, hpRatio: p.hp / Math.max(1, run.stats.maxLife) };
        const summonDamage = 1 + blessingQuery(run.blessings, 'summon.damage', summonCtx) / 100;
        const summonDuration = 1 + blessingQuery(run.blessings, 'summon.duration', summonCtx) / 100;
        // B2 群居凶牙：狼额外继承生命/伤害，不增加召唤数量。
        const pack = skill.summonType === 'wolf' && branch?.id === 'wolf_pack';
        const packLifeRatio = pack ? TUNING.passive.druidWolfPackLifeRatio : 0;
        const packDamageRatio = pack ? TUNING.passive.druidWolfPackDamageRatio : 0;
        if (skill.summonType === 'wolf') {
            const count = Math.min(3, 2 + Math.floor(rank / 5));
            // 成功施法才到达这里：整队换新，不再补狼或给旧狼续时。
            // 古木守望等其它有效召唤物不受影响。
            run.allies = run.allies.filter((a) => a.persistent || (a.type !== 'wolf' && a.until > this.time));
            for (let slot = 0; slot < count; slot++) {
                let spawn = this.wolfFollowSpot(run, slot);
                // 靠墙召唤时有限搜索可走且未被其他狼占据的位置。
                for (let k = 0; k < 24; k++) {
                    if (isWalkable(run.map, spawn.x, spawn.y, 12)
                        && hasLineOfSight(run.map, p.x, p.y, spawn.x, spawn.y)
                        && run.allies.every((a) => a.type !== 'wolf' || dist(a, spawn) >= 52)) break;
                    const angle = (k % 8) * Math.PI / 4 + slot * Math.PI / 3;
                    const radius = 42 + Math.floor(k / 8) * 26;
                    spawn = { x: p.x + Math.cos(angle) * radius, y: p.y + Math.sin(angle) * radius };
                }
                if (!isWalkable(run.map, spawn.x, spawn.y, 12)
                    || !hasLineOfSight(run.map, p.x, p.y, spawn.x, spawn.y)) spawn = { x: p.x, y: p.y };
                run.allies.push({
                    id: uid('wolf'),
                    type: 'wolf',
                    formationSlot: slot,
                    facingDir: { ...(p.moveDir || p.facing) },
                    x: spawn.x,
                    y: spawn.y,
                    radius: 12,
                    hp: Math.round((80 + rank * 20 + this.world.profile.level * 12) * (1 + TUNING.passive.druidWolfInheritLifeRatio + packLifeRatio)),
                    maxHp: Math.round((80 + rank * 20 + this.world.profile.level * 12) * (1 + TUNING.passive.druidWolfInheritLifeRatio + packLifeRatio)),
                    damage: (8 + rank * 4 + this.world.profile.level * 1.6 + (run.stats.summonPower || 0) * 30)
                        * summonDamage * (1 + (run.stats.damagePercent || 0) / 100) * (1 + packDamageRatio),
                    speed: 190,
                    attackCd: 720,
                    attackTimer: 0,
                    until: this.time + (skill.duration || 30000) * summonDuration,
                    facing: 1,
                });
            }
            this.effect('summon', p.x, p.y, skill.color || '#9ad88a', 0.6, 60);
        } else if (skill.summonType === 'sage') {
            run.allies = run.allies.filter((a) => a.type !== 'sage');
            run.allies.push({
                id: uid('sage'),
                type: 'sage',
                x: p.x - 38,
                y: p.y,
                radius: 14,
                until: this.time + (skill.duration || 20000),
                lavaCd: 0,
                facing: 1,
            });
            this.addBuff(run, {
                id: 'oak_sage',
                name: '古木守望',
                duration: skill.duration || 20000,
                mods: [
                    { stat: 'lifePercent', value: 20 + rank * 2 },
                    { stat: 'lifeRegen', value: 2 + rank * 0.3 },
                ],
                color: skill.color || '#c9ffb8',
            });
            this.effect('summon', p.x, p.y, skill.color || '#c9ffb8', 0.7, 70);
        }
        this.notify();
    }

    /**
     * 沿瞄准方向选择落点。
     * passWalls=true 时忽略路径上的墙体，只要求落点本身可站立（法师闪现）；
     * 冲锋仍默认遇墙即停，保持原路径阻挡。
     */
    findBlinkTarget(run, dir, distance, passWalls = false) {
        const p = run.player;
        const maxX = MAP_W * TILE - p.radius;
        const maxY = MAP_H * TILE - p.radius;
        let best = { x: p.x, y: p.y };
        const steps = Math.max(1, Math.ceil(distance / 8));
        for (let i = 1; i <= steps; i++) {
            const d = (distance * i) / steps;
            const nx = clamp(p.x + dir.x * d, p.radius, maxX);
            const ny = clamp(p.y + dir.y * d, p.radius, maxY);
            if (!isWalkable(run.map, nx, ny, p.radius)) {
                if (!passWalls) break;
                continue;
            }
            best = { x: nx, y: ny };
        }
        // 穿墙后落点可能仍压在墙体内（高速位移/边界），回退到最近可站立空地，避免卡墙或飞出地图。
        if (!isWalkable(run.map, best.x, best.y, p.radius)) {
            const open = this.findOpenPointNear(run.map, best.x, best.y, p.radius);
            if (open) best = open;
        }
        return best;
    }

    updateWhirlwind(run, dt) {
        const p = run.player;
        if (!p.whirlwind) return;
        if (this.time >= p.whirlwind.until) {
            p.whirlwind = null;
            return;
        }
        if (this.time >= p.whirlwind.nextTick) {
            p.whirlwind.nextTick += p.whirlwind.tick;
            this.applyAoE(run, p.whirlwind.parts, p.x, p.y, p.whirlwind.radius, { source: p.whirlwind.skillId });
            this.effect('whirl', p.x, p.y, '#ff6b4a', 0.6, p.whirlwind.radius * 0.9);
        }
    }

    /** 圣火属于本人被动，不随光环切换重置计时，也不会在暂停后补算伤害。 */
    updateHolyFire(run) {
        const profile = this.world.profile;
        if (profile?.classId !== 'paladin' || !this.canCombatAct(run)
            || (this.tutorial.active && this.tutorial.data.step !== 'attack')) return;
        const rank = profile.skills.aura || 0;
        if (rank <= 0) return;
        const p = run.player;
        if (this.time < (p.holyFireAt || 0)) return;
        const cls = getClass(profile.classId);
        const auraSkill = cls.skills.find((s) => s.id === 'aura');
        const fire = auraSkill.holyFire;
        p.holyFireAt = this.time + fire.tick;
        const effectiveRank = effectiveSkillRank(profile, run.stats, 'aura');
        const maxRadius = cls.basic.range * fire.maxBasicRangeMultiplier;
        const growth = clamp((effectiveRank - 1) / Math.max(1, auraSkill.maxRank - 1), 0, 1);
        const radius = Math.min(maxRadius, fire.radius + (maxRadius - fire.radius) * growth);
        const amount = fire.base + effectiveRank * fire.perRank + profile.level * fire.levelScale;
        this.applyAoE(run, [{ amount, element: 'fire' }], p.x, p.y, radius, {
            source: 'holy_fire', lineOfSight: true,
        });
        // 每次脉冲新建效果，伤害与两套渲染共享当次成长后的半径；按当前元素光环切换光圈表现。
        this.spawnElementAuraFx(p.x, p.y, profile.auraId, radius);
    }

    applyAoE(run, parts, x, y, radius, opts = {}) {
        const ctx = { depth: run.depth, hpRatio: run.player.hp / Math.max(1, run.stats.maxLife) };
        const areaRadius = Math.max(1, radius * (1 + blessingQuery(run.blessings, 'area.radius', ctx) / 100));
        const areaDamage = 1 + blessingQuery(run.blessings, 'area.damage', ctx) / 100;
        const scaled = areaDamage === 1 ? parts : parts.map((part) => ({ ...part, amount: part.amount * areaDamage }));
        for (const m of run.monsters) {
            if (m.dead) continue;
            if (opts.exclude && m.id === opts.exclude) continue;
            const reach = areaRadius + m.radius;
            const dx = m.x - x;
            const dy = m.y - y;
            if (dx * dx + dy * dy > reach * reach) continue;
            if (opts.lineOfSight && !hasLineOfSight(run.map, x, y, m.x, m.y)) continue;
            this.damageMonster(run, m, scaled, opts);
        }
    }

    // B1a：燃烧到期引爆。主目标不二次结算；noStatus 防止引爆火雨再次附着燃烧形成连锁。
    detonateBurn(run, m) {
        const bossK = m.isBoss ? TUNING.status.fire.bossStackFactor : 1;
        const base = Math.max(1, Math.round(m.burn.dps * TUNING.status.fire.detonateRatio * (m.burnStacks || 1)));
        const amount = Math.max(1, Math.round(base * bossK));
        this.effect('fireball_burst', m.x, m.y, '#ff7a3c', 0.8, TUNING.status.fire.detonateRadius);
        this.applyAoE(run, [{ amount, element: 'fire' }], m.x, m.y, TUNING.status.fire.detonateRadius, {
            source: 'burn_detonate', exclude: m.id, noStatus: true,
        });
    }

    // B1a：叠审判标记；叠满触发一次圣光爆发并清层。
    applyHolyMark(run, m) {
        const boss = !!m.isBoss;
        const threshold = boss ? TUNING.status.holyMark.bossBurstStacks : TUNING.status.holyMark.burstStacks;
        const cap = Math.max(threshold, Math.round(TUNING.status.holyMark.maxStacks * (boss ? TUNING.status.holyMark.bossStackFactor : 1)));
        const stacks = Math.min(cap, (m.holyMark?.stacks || 0) + 1);
        m.holyMark = { stacks, until: this.time + TUNING.status.holyMark.duration };
        if (stacks >= threshold) {
            this.holyMarkBurst(run, m);
            m.holyMark = null;
        }
    }

    holyMarkBurst(run, m) {
        const lv = this.world?.profile?.level || run.player?.level || 1;
        const amount = Math.max(1, Math.round((8 + lv * 1.5) * TUNING.status.holyMark.burstRatio));
        this.effect('crit', m.x, m.y - 4, '#ffe9a8', 0.5, 20);
        this.damageMonster(run, m, [{ amount, element: 'holy' }], {
            source: 'holy_mark_burst', noStatus: true,
        });
    }

    // B3a：统一叠燃烧层（火焰命中与机制暗金复用），Boss 层数折算走既有规则。
    applyBurnStack(run, m, fireAmount) {
        const resist = clamp(m.resist?.fire || 0, -50, 90);
        const k = 1 - (resist / 100) * TUNING.status.resistMitigationWeight;
        const dps = Math.max(1, fireAmount * TUNING.status.fire.dotRatio);
        const boss = !!m.isBoss;
        const stackCap = Math.max(1, Math.round(TUNING.status.fire.maxStacks * (boss ? TUNING.status.fire.bossStackFactor : 1)));
        const threshold = boss ? TUNING.status.fire.bossDetonateStacks : TUNING.status.fire.detonateStacks;
        m.burnStacks = Math.min(stackCap, (m.burnStacks || 0) + 1);
        m.burn = { dps, until: this.time + TUNING.status.fire.dotDuration * k, element: 'fire' };
        // 刷新燃烧只续时长，保留 DoT tick 进度与伤害字聚合，持续火攻下 DoT 仍按既定节奏跳。
        if (m.burnTick == null) m.burnTick = 0;
        // B1a：叠满阈值且引爆冷却结束才引爆；冷却内叠满只封层，不炸、不清层。
        const detonateReady = this.time >= (m.burnDetonateUntil || 0);
        if (m.burnStacks >= threshold && detonateReady) {
            this.detonateBurn(run, m);
            m.burnDetonateUntil = this.time + TUNING.status.fire.detonateCooldownMs;
            m.burn = null;
            m.burnTick = 0;
            m.burnAccum = 0;
            m.burnFloatTimer = 0;
            m.burnStacks = 0;
        }
    }

    // B3a 法师 · 烬镰杖：普攻命中叠一层燃烧。
    fxEmberReaper(run, ctx) {
        const m = ctx?.monster;
        if (!m || m.dead) return;
        this.applyBurnStack(run, m, TUNING.itemEffect.emberReaper.fireAmount);
    }

    // B3a 法师 · 索魂法典：击杀触发范围闪电 AoE，不串击杀链、不附加缴械；概率在分发层判定。
    fxChainRelic(run, ctx) {
        const m = ctx?.monster;
        if (!m) return;
        const lv = this.world?.profile?.level || run.player?.level || 1;
        const amount = Math.max(1, Math.round(TUNING.itemEffect.chainRelic.amountBase + lv * TUNING.itemEffect.chainRelic.amountPerLevel));
        this.applyAoE(run, [{ amount, element: 'light' }], m.x, m.y, TUNING.itemEffect.chainRelic.radius, {
            source: 'chain_relic', exclude: m.id, noStatus: true,
        });
        this.effect('nova', m.x, m.y, '#9fd0ff', 0.6, TUNING.itemEffect.chainRelic.radius);
    }

    // B3a 法师 · 灰幕甲：受伤后短时全抗 + 移速 Buff。
    fxAshVeil(run) {
        const p = run.player;
        if (!p || p.hp <= 0) return;
        this.addBuff(run, {
            id: 'ash_veil', name: '灰幕', duration: TUNING.itemEffect.ashVeil.duration,
            mods: [
                { stat: 'allRes', value: TUNING.itemEffect.ashVeil.allRes },
                { stat: 'moveSpeed', value: TUNING.itemEffect.ashVeil.moveSpeed },
            ],
            color: '#c9b8a8', silent: true,
        });
    }

    // B3a 圣骑 · 裁断盔：神圣命中额外叠审判标记；概率在分发层判定。
    fxJudgeCirclet(run, ctx) {
        const m = ctx?.monster;
        if (!m || m.dead) return;
        this.applyHolyMark(run, m);
    }

    // B3a 圣骑 · 反伤护手：受击反弹神圣 AoE，不触发反伤击杀链。
    fxRetortGrip(run) {
        const p = run.player;
        if (!p) return;
        const lv = this.world?.profile?.level || p.level || 1;
        const amount = Math.max(1, Math.round(TUNING.itemEffect.retortGrip.amountBase + lv * TUNING.itemEffect.retortGrip.amountPerLevel));
        this.applyAoE(run, [{ amount, element: 'holy' }], p.x, p.y, TUNING.itemEffect.retortGrip.radius, {
            source: 'retort_grip', noStatus: true,
        });
        this.effect('nova', p.x, p.y, '#ffe9a8', 0.5, TUNING.itemEffect.retortGrip.radius);
    }

    // B3a 圣骑 · 圣域戒：施法后短时增伤 Buff。
    fxSanctuarySignet(run) {
        const p = run.player;
        if (!p || p.hp <= 0) return;
        this.addBuff(run, {
            id: 'sanctuary_signet', name: '圣域', duration: TUNING.itemEffect.sanctuarySignet.duration,
            mods: [{ stat: 'damagePercent', value: TUNING.itemEffect.sanctuarySignet.damagePercent }],
            color: '#ffe9a8', silent: true,
        });
    }

    // B3b 狂战 · 嗜血战戒：击杀叠血怒（addRage 内部已限定仅狂战）。
    fxBloodRing(run) {
        this.addRage(run, TUNING.itemEffect.bloodRing.stacks);
    }

    // B3b 狂战 · 碎颅巨斧：暴击追加按本次伤害比例的物理小伤；noItemEffect 防递归。
    fxSkullSplitter(run, ctx) {
        const m = ctx?.monster;
        if (!m || m.dead || !ctx?.crit) return;
        const amount = Math.max(1, Math.round((ctx.damage || 0) * TUNING.itemEffect.skullSplitter.damageRatio));
        this.damageMonster(run, m, [{ amount, element: 'physical' }], {
            source: 'skull_splitter', noStatus: true, noItemEffect: true,
        });
    }

    // B3b 狂战 · 诛将战镰：仅对 Boss / 精英 / 冠军叠破甲层，普通怪不叠。
    fxGiantBane(run, ctx) {
        const m = ctx?.monster;
        if (!m || m.dead) return;
        if (!(m.isBoss || m.isElite || m.isChampion)) return;
        const cap = TUNING.itemEffect.giantBane.maxStacks;
        const cur = m.armorBreak && this.time < m.armorBreak.until ? m.armorBreak.stacks : 0;
        m.armorBreak = {
            stacks: Math.min(cap, cur + 1),
            until: this.time + TUNING.itemEffect.giantBane.durationMs,
        };
    }

    // B3b 德鲁伊 · 群嚎鹿角杖：存活狼获得临时攻击/生命强化。
    fxPackCall(run) {
        const wolves = (run.allies || []).filter((a) => a.type === 'wolf' && a.hp > 0);
        if (!wolves.length) return;
        const until = this.time + TUNING.itemEffect.packCall.durationMs;
        for (const w of wolves) {
            w.packBoostUntil = until;
            w.packBoostMult = 1 + TUNING.itemEffect.packCall.boostRatio;
            const heal = Math.round(w.maxHp * TUNING.itemEffect.packCall.healRatio);
            w.hp = Math.min(w.maxHp, w.hp + heal);
        }
    }

    // B3b 德鲁伊 · 苔甲：受伤时按存活狼数回复主人生命。
    fxMossCarapace(run) {
        const p = run.player;
        if (!p || p.hp <= 0) return;
        const wolves = (run.allies || []).filter((a) => a.type === 'wolf' && a.hp > 0).length;
        if (wolves <= 0) return;
        const heal = Math.max(1, Math.round(run.stats.maxLife * TUNING.itemEffect.mossCarapace.healPerWolfRatio * wolves));
        const before = p.hp;
        p.hp = Math.min(run.stats.maxLife, before + heal);
        this.queueHealFloat(run, p.hp - before);
    }

    // B3b 德鲁伊 · 春根靴：击杀回复少量生命与法力。
    fxSpringRoot(run) {
        const p = run.player;
        if (!p || p.hp <= 0) return;
        const beforeHp = p.hp;
        p.hp = Math.min(run.stats.maxLife, p.hp + TUNING.itemEffect.springRoot.healAmount);
        this.queueHealFloat(run, p.hp - beforeHp);
        p.mana = Math.min(run.stats.maxMana, (p.mana || 0) + TUNING.itemEffect.springRoot.manaAmount);
    }

    // B3b 通用 · 拾攫腰带：击杀短时提升寻宝 / 金币。
    fxGrabLine(run) {
        const p = run.player;
        if (!p || p.hp <= 0) return;
        this.addBuff(run, {
            id: 'grab_line', name: '拾攫', duration: TUNING.itemEffect.grabLine.durationMs,
            mods: [
                { stat: 'magicFind', value: TUNING.itemEffect.grabLine.magicFind },
                { stat: 'goldFind', value: TUNING.itemEffect.grabLine.goldFind },
            ],
            color: '#f2d45c', silent: true,
        });
    }

    /* ------------------------------------------------------------------ */
    /* 战斗结算                                                           */
    /* ------------------------------------------------------------------ */

    // 控制时长折算：Boss 减半，精英 / 冠军按档位，普通怪不折算。
    controlFactor(m) {
        return calcControlFactor(m);
    }

    // 给玩家挂减速：取更强一档，时长刷新不叠层。
    applyPlayerSlow(run, amount, ms) {
        const p = run.player;
        const clamped = clamp(amount, 0, 0.9);
        if (!(p.slowUntil && p.slowUntil > this.time) || clamped >= (p.slowAmount || 0)) {
            p.slowAmount = clamped;
        }
        p.slowUntil = Math.max(p.slowUntil || 0, this.time + ms);
    }

    // 给玩家挂持续性伤害（火团点燃等）：刷新时长、不叠层。
    applyPlayerBurn(run, dps, ms, element) {
        const p = run.player;
        p.burn = { dps: Math.max(1, dps), until: this.time + ms, element: element || 'fire' };
    }

    // 狂战低血派生：hpRatio 0–50% 区间线性提升物理穿透 / 增伤 / 吸血。
    berserkerLowHp(run) {
        if (this.world.profile?.classId !== 'berserker') return { pen: 0, damage: 0, lifesteal: 0 };
        const stats = run.stats;
        const hpRatio = run.player.hp / Math.max(1, stats.maxLife);
        const t = clamp(1 - hpRatio / 0.5, 0, 1);
        return {
            pen: TUNING.passive.berserkerLowHpPen * t,
            damage: TUNING.passive.berserkerLowHpDamage * t,
            lifesteal: TUNING.passive.berserkerLowHpLifesteal * t,
        };
    }

    // B1b：狂战血怒叠层（仅狂战）；刷新持续窗口，封顶上限。
    addRage(run, n = 1) {
        if (this.world.profile?.classId !== 'berserker') return;
        run.rageStacks = Math.min(TUNING.passive.berserkerRageMaxStacks, (run.rageStacks || 0) + n);
        run.rageUntil = this.time + TUNING.passive.berserkerRageDurationMs;
    }

    // B1b：血怒独立增伤比例（%）；窗口过期由主循环归零。
    rageDamageBonus(run) {
        if (this.world.profile?.classId !== 'berserker') return 0;
        if (!run.rageStacks || this.time >= (run.rageUntil || 0)) return 0;
        return run.rageStacks * TUNING.passive.berserkerRageDamagePerStack;
    }

    /** 伤害转化：按穿透/易伤后的有效留存率选元素（留存越高=减伤越少）；各系留存接近时保留物理。 */
    bestConvertElement(m, run) {
        const stats = run?.stats || {};
        const p = run?.player;
        const ctx = {
            depth: run?.depth || 1,
            hpRatio: p ? p.hp / Math.max(1, stats.maxLife || 1) : 1,
            target: m,
        };
        const armorPen = clamp(
            blessingQuery(run?.blessings, 'offense.armorPen', ctx) + this.berserkerLowHp(run).pen, 0, 60,
        );
        const elemPen = clamp(stats.elemPen || 0, 0, 75);
        const retention = {};
        for (const e of ['physical', 'fire', 'cold', 'light', 'poison']) {
            if (e === 'physical') {
                const armor = Math.max(0, (m.defense || 0) * (1 - armorPen / 100));
                const armorMit = Math.min(0.65, armor / (armor + 160 + (m.level || 1) * 10));
                const physRes = clamp(m.resist?.physical || 0, -50, 90) / 100;
                retention[e] = (1 - armorMit) * (1 - physRes);
            } else {
                const effRes = clamp(((m.resist?.[e] || 0) + this.vulnResist(m, e)) - elemPen, -50, 90) / 100;
                retention[e] = 1 - effRes;
            }
        }
        const vals = Object.values(retention);
        if (Math.max(...vals) - Math.min(...vals) < 0.08) return 'physical';
        let best = 'physical';
        let bestKeep = retention.physical;
        for (const e of ['fire', 'cold', 'light', 'poison']) {
            if (retention[e] > bestKeep) { best = e; bestKeep = retention[e]; }
        }
        return best;
    }

    damageMonster(run, m, parts, opts = {}) {
        if (!m || m.dead || (this.tutorial.active && !m.tutorialGuide)) return 0;
        // 记录最近一次有效伤害来源，供击杀归属（机关击杀统计用，仅本 run 内存）。
        if (opts.source) m.lastHitBy = opts.source;
        // quiet：DoT 等周期性伤害结算，不飘字、不闪白、不播命中音；noStatus：结算自身不再附着新的元素状态。
        const quiet = opts.quiet === true;
        const noStatus = opts.noStatus === true;
        if (m.dodge && Math.random() < m.dodge) {
            diagnostics?.monster(m, opts.source, m.hp, parts.filter(Boolean).map((part) => ({
                element: part.element || 'physical', base: part.amount, resolved: 0,
            })), 0, null, 'dodge');
            this.addFloating(m.x, m.y - 20, '闪避', '#b8b8c8', 0.6, false, { category: 'status' });
            return 0;
        }
        const stats = run.stats;
        const p = run.player;
        const ctx = {
            depth: run.depth,
            hpRatio: p.hp / Math.max(1, stats.maxLife),
            target: m,
        };
        const hasBuff = (id) => p.buffs.some((b) => b.id === id);
        const weaponMastery = hasBuff('weapon_mastery') || this.activeBranchForSkill({ id: 'bloodlust' }).id === 'weapon_mastery';
        const doubleEdge = hasBuff('double_edge') || this.activeBranchForSkill({ id: 'frenzy' }).id === 'double_edge';
        const blessedBlade = hasBuff('blessed_blade');
        const damageConvert = hasBuff('damage_convert');
        let crit = Math.random() * 100 < clamp(stats.critChance, 0, 90);
        // 武器掌握：暴击后按配置概率二次判定，通过则本次全额税前吸血且暴伤再翻倍。
        // 注意用 *100 与百分比比较，切勿写成 Math.random() < 10（恒真，导致每次暴击都会心爆）。
        let masterySecondRoll = false;
        if (crit && weaponMastery && Math.random() * 100 < TUNING.passive.weaponMasterySecondChance) {
            masterySecondRoll = true;
        }
        const critMult = crit ? (1 + stats.critDamage / 100) * (masterySecondRoll ? 2 : 1) : 1;
        // 祝福只在这一个最终伤害入口修正，避免漏掉投射物/DoT/召唤物等路径。
        const low = this.berserkerLowHp(run);
        const rageBonus = this.rageDamageBonus(run);
        const damageMult = 1 + blessingQuery(run.blessings, 'offense.damage', ctx) / 100 + low.damage / 100 + rageBonus / 100;
        const eliteMult = (m.isBoss || m.isElite || m.isChampion)
            ? 1 + (blessingQuery(run.blessings, 'offense.bossDamage', ctx) + (stats.bossDamage || 0)) / 100 : 1;
        const armorPen = clamp(blessingQuery(run.blessings, 'offense.armorPen', ctx) + low.pen, 0, 60);
        const convert = clamp(blessingQuery(run.blessings, 'element.convert', ctx), 0, 80);
        const sourceParts = [];
        // 伤害转化：普攻物理伤害重定向到目标抗性最低（减伤最少）的元素；全抗接近时默认物理。
        const convertElem = damageConvert && opts.source === 'basic' ? this.bestConvertElement(m, run) : null;
        for (const part of parts) {
            if (!part || !part.amount) continue;
            let element = part.element || 'physical';
            if (convertElem && element === 'physical') element = convertElem;
            if (convert > 0 && element === 'physical') {
                const converted = part.amount * convert / 100;
                if (part.amount - converted > 0) sourceParts.push({ amount: part.amount - converted, element: 'physical' });
                if (converted > 0) sourceParts.push({ amount: converted, element: 'fire' });
            } else {
                sourceParts.push({ amount: part.amount, element });
            }
        }
        let total = 0;
        let color = '#e9e2d2';
        const elemHit = { fire: 0, cold: 0, light: 0 };
        const breakdown = diagnostics ? [] : null;
        // B3b 诛将战镰：破甲层在持续时间内每层提高目标受到的伤害。
        const breakBonus = m.armorBreak && this.time < m.armorBreak.until
            ? m.armorBreak.stacks * TUNING.itemEffect.giantBane.perStackDamage : 0;
        for (const part of sourceParts) {
            let amount = part.amount * critMult * damageMult * eliteMult;
            if (breakBonus > 0) amount *= 1 + breakBonus / 100;
            const element = part.element || 'physical';
            // 闪电伤害在区间内随机浮动（下限 1 由最终 total 保底）。
            if (element === 'light') {
                amount *= 1 + (Math.random() * 2 - 1) * TUNING.status.light.jitter;
            }
            const scaled = amount;
            color = {
                physical: '#e9e2d2', fire: '#ff7a3c', cold: '#7cc8ff', light: '#ffe36e',
                poison: '#5c8f3e', magic: '#b68cff', holy: '#ffe9a8',
            }[element] || '#e9e2d2';
            if (element === 'physical') {
                const armor = Math.max(0, (m.defense || 0) * (1 - armorPen / 100));
                amount *= 1 - Math.min(0.65, armor / (armor + 160 + m.level * 10));
                amount *= 1 - clamp(m.resist?.physical || 0, -50, 90) / 100;
            } else {
                amount *= 1 + blessingQuery(run.blessings, `element.${element}`, ctx) / 100;
                // 元素穿透（全元素通用）：抗性结算前先扣除穿透部分。
                const pen = clamp(stats.elemPen || 0, 0, 75);
                const effResist = clamp(((m.resist?.[element] || 0) + this.vulnResist(m, element)) - pen, -50, 90);
                amount *= 1 - effResist / 100;
            }
            const mitigated = amount;
            if (m.tags.indexOf('undead') >= 0) {
                amount *= 1 + (stats.damageVsUndead || 0) / 100;
                if (opts.undeadMultiplier) amount *= opts.undeadMultiplier;
            }
            // B1a：审判标记期间，受到的神圣/物理伤害提高（独立乘区，按层数封顶）。
            if (m.holyMark && (element === 'holy' || element === 'physical')) {
                const vuln = Math.min(TUNING.status.holyMark.maxVuln, m.holyMark.stacks * TUNING.status.holyMark.vulnPerStack);
                amount *= 1 + vuln / 100;
            }
            if (elemHit[element] !== undefined) elemHit[element] += amount;
            breakdown?.push({ element, base: part.amount, scaled, mitigated, resolved: amount });
            total += amount;
        }
        // 伤害转化：最终伤害倍率（抗性减免之后，独立乘区）。
        if (damageConvert) total *= TUNING.passive.damageConvertMult;
        total = Math.max(1, Math.round(total));
        combatLog('[GM] dmg', m.key || m.id, total, '→ hp', Math.round(m.hp));
        // 祝福之剑：按目标最大生命比例的生命移除（不参与吸血/暴击；Boss 同比例结算）。
        let lifeRemoval = 0;
        if (blessedBlade && !opts.lifeRemovalApplied) {
            const removalRatio = 0.02 + 0.005 * (this.world.profile?.skills.holy_shield || 0);
            lifeRemoval = Math.max(1, Math.round((m.maxHp || m.hp) * removalRatio));
        }
        const hpBefore = m.hp;
        m.hp -= total + lifeRemoval;
        if (!quiet) m.hitFlash = 85;
        m.aggroed = true;
        run.damageDealt += total;
        // B1a：代表神圣技能命中叠审判标记；目标已死亡则不再挂标记。
        if (!m.dead && HOLY_MARK_SOURCES.includes(opts.source)) this.applyHolyMark(run, m);
        // B1b：狂战暴击叠血怒层；排除召唤物、DoT、反伤等非玩家主动来源。
        if (crit && TUNING.passive.berserkerRageCritStack && this.world.profile?.classId === 'berserker'
            && !['dot', 'wolf', 'bear', 'thorns', 'reflected', 'holy_mark_burst', 'burn_detonate'].includes(opts.source)) {
            this.addRage(run, 1);
        }
        if (!quiet) {
            this.addFloating(m.x, m.y - m.radius - 12, `${total}`, color, crit ? 1.05 : 0.82, crit, { category: crit ? 'critDamage' : 'normalDamage' });
            this.effect(crit ? 'crit' : 'hit', m.x, m.y - 4, color, 0.22, crit ? 20 : 12);
            if (masterySecondRoll) {
                this.addFloating(m.x, m.y - m.radius - 32, `会心爆:${total}`, '#ff6a3c', 1.2, true, { style: 'crit_mastery', category: 'critMastery' });
            }
            if (crit) this.world.view.shake = Math.min(7, this.world.view.shake + 2.5);
            // 命中停顿分级：普通 30ms / 暴击 70ms / 重击 100ms；DoT(quiet) 不触发。
            const heavySources = ['slam', 'battle_axe_split', 'arcane_shockwave', 'smite_charge', 'axe_sweep'];
            const isHeavy = opts.heavy === true || heavySources.includes(opts.source);
            const stopMs = crit ? 70 : isHeavy ? 100 : 30;
            this.hitStopUntil = Math.max(this.hitStopUntil, this.time + stopMs);
            // 击退与受击硬直：DoT/反伤/召唤物/队友攻击不击退；Boss/冠军/精英与大体型大幅减免。
            const noKnock = ['dot', 'thorns', 'wolf', 'bear', 'holy_ward', 'reflected', 'grayblood'];
            if (total > 0 && !noKnock.includes(opts.source)) {
                const kdx = m.x - p.x, kdy = m.y - p.y;
                const kdd = Math.hypot(kdx, kdy) || 1;
                let kb = crit ? 38 : isHeavy ? 32 : 24;
                let kbResist = 1;
                if (m.isBoss || m.isChampion) kbResist = 0.12;
                else if (m.isElite) kbResist = 0.25;
                if ((m.radius || 16) > 26) kbResist *= 0.55;
                kb *= kbResist;
                if (kb > 2) {
                    m.kbX = kdx / kdd * kb;
                    m.kbY = kdy / kdd * kb;
                    m.kbUntil = this.time + 130;
                }
            }
        }
        if (opts.slow) {
            m.slowUntil = Math.max(m.slowUntil, this.time + (opts.slowDuration || 2000) * this.controlFactor(m));
            m.slowAmount = Math.max(m.slowAmount, opts.slow);
        }
        if (opts.root) m.rootUntil = Math.max(m.rootUntil, this.time + opts.root * this.controlFactor(m));
        // 元素真实状态：按命中元素分流；时长 / 幅度受控制折算与对应抗性减免。
        const ctrlFactor = this.controlFactor(m);
        const statusResistFactor = (element) => {
            const resist = clamp(m.resist?.[element] || 0, -50, 90);
            return 1 - (resist / 100) * TUNING.status.resistMitigationWeight;
        };
        if (!noStatus) {
            if (elemHit.cold > 0) {
                const k = statusResistFactor('cold');
                const dur = TUNING.status.cold.slowDuration * ctrlFactor * k;
                const amt = clamp(TUNING.status.cold.slowAmount * k, 0.05, 0.8);
                m.slowUntil = Math.max(m.slowUntil, this.time + dur);
                m.slowAmount = Math.max(m.slowAmount, amt);
                this.sfx?.playFx?.('cold');
            }
            if (elemHit.fire > 0) {
                this.applyBurnStack(run, m, elemHit.fire);
                this.sfx?.playFx?.('fire');
            }
            if (elemHit.light > 0) {
                const k = statusResistFactor('light');
                const dur = TUNING.status.light.disableDuration * ctrlFactor * k;
                // 缴械内置冷却：同一目标 1.5 秒内再次被闪电命中，不刷新、不叠加禁普攻时长。
                if (this.time >= (m.disableLockUntil || 0)) {
                    m.disableUntil = Math.max(m.disableUntil, this.time + dur);
                    m.disableLockUntil = this.time + TUNING.status.light.disableLock;
                }
                this.sfx?.playFx?.('lightning');
            }
        }
        // 吸血与元素附魔在命中后结算；击杀仍走唯一 killMonster。
        // 武器掌握二次判定：本次全额税前吸血；祝福之剑生命移除部分不参与吸血。
        let lifesteal = clamp(blessingQuery(run.blessings, 'offense.lifesteal', ctx) + low.lifesteal + (stats.lifesteal || 0), 0, 25);
        if (masterySecondRoll) lifesteal = Math.max(lifesteal, 100);
        if (lifesteal > 0 && total > 0) {
            const heal = Math.max(1, Math.round(total * lifesteal / 100));
            const before = p.hp;
            p.hp = Math.min(stats.maxLife, before + heal);
            // 伤害吸血飘字：只计实际回复量，同批合并，超过阈值才显示。
            this.queueHealFloat(run, p.hp - before);
        }
        if (blessingHas(run.blessings, 'elementStatus') && !m.burn) {
            m.burn = { dps: Math.max(1, total * 0.08), until: this.time + 3000, element: 'fire' };
            m.burnAccum = 0;
            m.burnFloatTimer = 0;
        }
        // 镜影猎手：首次受伤留镜壳，下次受伤反弹 0.5 倍冰伤后碎壳。
        if (m.key === 'mirror_stalker' && total > 0) {
            if (m.shieldUp) {
                m.shieldUp = false;
                this.damagePlayer(run, Math.max(1, Math.round(total * 0.5)), 'cold', m.name, { action: 'mirror' });
                this.effect('nova', m.x, m.y, m.accent, 0.35, 40);
            } else {
                m.shieldUp = true;
                this.addFloating(m.x, m.y - 26, '镜壳', '#b68cff', 0.6, true, { category: 'status' });
            }
        }
        // 装备机制效果：普攻/技能命中事件；noItemEffect 供机制追加伤害回调自身时避免递归。
        // elements 为本击结算后的实际元素，供机制暗金按元素命中条件过滤。
        if (!opts.noItemEffect) {
            dispatchItemEffects(this, run, this.world.profile, 'onAttack', {
                monster: m, damage: total, crit,
                elements: sourceParts.map((part) => part.element || 'physical'),
            }, this.time);
        }
        if (!quiet) this.sfx?.play(crit ? 'crit' : 'hit');
        // 处决：普通怪低于阈值且未被这一击打死时直接清空。
        if (m.hp > 0 && !m.isBoss && !m.isElite && !m.isChampion) {
            const execute = clamp(blessingQuery(run.blessings, 'offense.execute', ctx), 0, 20);
            const maxHp = Math.max(1, m.maxHp || m.hp);
            if (execute > 0 && m.hp <= maxHp * execute / 100) {
                m.hp = 0;
                this.addFloating(m.x, m.y - m.radius - 26, '处决', '#ffcf5c', 0.9, true, { category: 'status' });
            }
        }
        diagnostics?.monster(m, opts.source, hpBefore, breakdown, total, {
            crit, critMult, damageMult, eliteMult, lifeRemoval,
            convertMult: damageConvert ? TUNING.passive.damageConvertMult : 1,
        }, m.hp === 0 && hpBefore > total + lifeRemoval ? 'execute' : 'hit');
        if (m.hp <= 0) {
            this.killMonster(run, m);
        } else if (!opts.noChain && !opts.chained) {
            const chain = Math.floor(clamp(blessingQuery(run.blessings, 'projectile.chain', ctx), 0, 3));
            if (chain > 0) {
                let last = m;
                const hit = new Set([m.id]);
                for (let i = 0; i < chain; i++) {
                    let next = null;
                    let best = 180 * 180;
                    for (const other of run.monsters) {
                        if (other.dead || hit.has(other.id)) continue;
                        const ox = other.x - m.x;
                        const oy = other.y - m.y;
                        const distanceSq = ox * ox + oy * oy;
                        if (distanceSq < best) { best = distanceSq; next = other; }
                    }
                    if (!next) break;
                    hit.add(next.id);
                    this.damageMonster(run, next, parts.map((part) => ({ ...part, amount: part.amount * 0.55 })), {
                        ...opts, noChain: true, chained: true,
                    });
                    this.effect('lightning', last.x, last.y, '#ffe36e', 0.45, 0, 0, {
                        x2: next.x, y2: next.y,
                    });
                    last = next;
                }
            }
        }
        return total;
    }

    damagePlayer(run, amount, element, sourceName, opts = {}) {
        const p = run.player;
        if (p.dead || p.invuln > 0 || this.tutorial.active) return 0;
        // 防御性兜底：非法/缺失伤害数值按 0 处理，避免 NaN 血量把整场战斗卡死。
        const rawAmount = Number(amount);
        if (!Number.isFinite(rawAmount) || rawAmount <= 0) return 0;
        amount = rawAmount;
        const stats = run.stats;
        const ctx = { depth: run.depth, hpRatio: p.hp / Math.max(1, stats.maxLife) };
        const isTrap = opts.isTrap === true;
        const hpBefore = p.hp;
        const procs = run.blessings ? collectBlessingProcs(run.blessings, 'onHurt', this.time) : [];
        const dodge = clamp(blessingQuery(run.blessings, 'defense.dodgeChance', ctx), 0, 40);
        if (dodge > 0 && Math.random() * 100 < dodge) {
            diagnostics?.incoming(sourceName, opts, element, hpBefore, p.hp, amount, 0, 'dodge');
            this.addFloating(p.x, p.y - 26, '闪避', '#7fd8d0', 0.6, false, { category: 'status' });
            this.effect('block', p.x, p.y, '#7fd8d0', 0.2, 20);
            this.sfx?.play('dodge');
            this.hitStopUntil = Math.max(this.hitStopUntil, this.time + 20);
            return 0;
        }
        if (Math.random() * 100 < stats.blockChance) {
            diagnostics?.incoming(sourceName, opts, element, hpBefore, p.hp, amount, 0, 'block');
            this.addFloating(p.x, p.y - 26, '格挡', '#f2d45c', 0.6, false, { category: 'status' });
            this.effect('block', p.x, p.y, '#f2d45c', 0.2, 20);
            this.sfx?.play('block');
            this.hitStopUntil = Math.max(this.hitStopUntil, this.time + 40);
            return 0;
        }
        let dmg = amount * (1 + blessingQuery(run.blessings, 'risk.monsterDamage', ctx) / 100);
        const formula = diagnostics ? { afterRisk: dmg } : null;
        const convertActive = p.buffs.some((b) => b.id === 'damage_convert');
        if (element === 'physical') {
            // 伤害转化期间防御归零：物理减免按 0 防御计算。
            const effDef = convertActive ? 0 : stats.defense;
            dmg *= 1 - Math.min(0.6, effDef / (effDef + 220 + this.world.profile.level * 18));
        } else {
            const res = stats[element + 'Res'] ?? stats.allRes ?? 0;
            dmg *= 1 - clamp(res, -50, 75) / 100;
        }
        if (formula) formula.afterDefense = dmg;
        dmg *= 1 - (stats.reduceDamage || 0) / 100;
        if (formula) formula.afterReduction = dmg;
        // 机关防护：只对机关伤害生效，不影响怪物伤害。
        if (isTrap) {
            const trapReduction = clamp(blessingQuery(run.blessings, 'defense.trapDamage', ctx), 0, 40);
            dmg *= 1 - trapReduction / 100;
        }
        dmg = Math.max(1, Math.round(dmg));
        if (formula) formula.beforeShield = dmg;
        // 护盾在扣血前按优先级分层吸收；来源与冷却由祝福 proc 维护。
        const shield = Math.max(0, p.blessingShield || 0);
        if (shield > 0 && this.time <= (p.blessingShieldUntil || 0)) {
            const absorbed = Math.min(dmg, shield);
            this.absorbShield(p, absorbed);
            dmg -= absorbed;
            if (absorbed > 0) this.addFloating(p.x, p.y - 42, `护盾 -${absorbed}`, '#f2d45c', 0.6, false, { category: 'shield' });
        }
        if (formula) formula.absorbed = formula.beforeShield - dmg;
        // 不灭余烬：每局一次，1 HP、2 秒无敌并击退周围敌人。
        if (dmg > 0 && p.hp - dmg <= 0 && blessingHas(run.blessings, 'deathPrevent')
            && !run.blessingDeathPreventUsed) {
            run.blessingDeathPreventUsed = true;
            p.hp = 1;
            diagnostics?.incoming(sourceName, opts, element, hpBefore, p.hp, amount, dmg, 'death_prevent', formula);
            p.invuln = 2000;
            this.effect('nova', p.x, p.y, '#ffcf5c', 1.2, 180);
            this.addFloating(p.x, p.y - 34, '不灭余烬', '#ffcf5c', 1.1, true, { category: 'status' });
            this.world.view.shake = 10;
            for (const m of run.monsters) {
                if (m.dead) continue;
                if (Math.hypot(m.x - p.x, m.y - p.y) > 180) continue;
                const angle = Math.atan2(m.y - p.y, m.x - p.x);
                m.x += Math.cos(angle) * 46;
                m.y += Math.sin(angle) * 46;
            }
            run.damageTaken += Math.max(0, dmg);
            run.lastDamageSource = sourceName || '';
            run.lastDamageElement = element || 'physical';
            run.lastDamageAction = opts.action || '';
            return dmg;
        }
        // 狂战灰血：每 run 一次，致死强制存活 5 秒，期间仅可吸血回血、锁 ≥1 血。
        if (dmg > 0 && p.hp - dmg <= 0 && this.world.profile?.classId === 'berserker'
            && p.deathSave && !p.deathSave.used) {
            p.deathSave.used = true;
            p.deathSave.active = true;
            p.deathSave.until = this.time + TUNING.passive.berserkerDeathSaveMs;
            p.deathSave.fadeUntil = 0;
            p.hp = 1;
            diagnostics?.incoming(sourceName, opts, element, hpBefore, p.hp, amount, dmg, 'grayblood', formula);
            p.invuln = Math.max(p.invuln, 500);
            this.effect('grayblood', p.x, p.y, '#b03a3a', 1.0, 40);
            this.addFloating(p.x, p.y - 34, '血战不屈', '#ff6b5a', 1.1, true, { category: 'status' });
            this.sfx?.playFx?.('grayblood');
            run.damageTaken += Math.max(0, dmg);
            run.lastDamageSource = sourceName || '';
            run.lastDamageElement = element || 'physical';
            run.lastDamageAction = opts.action || '';
            return dmg;
        }
        const floorHp = p.deathSave?.active ? 1 : 0;
        p.hp = Math.max(floorHp, p.hp - dmg);
        diagnostics?.incoming(sourceName, opts, element, hpBefore, p.hp, amount, dmg, 'hit', formula);
        p.hurt = 120;
        this.quests.cancelChannels(run, 'hurt');
        run.damageTaken += dmg;
        run.lastDamageSource = sourceName || '';
        run.lastDamageElement = element || 'physical';
        run.lastDamageAction = opts.action || '';
        if (dmg > 0) {
            this.world.view.damageFlash = Math.min(1, this.world.view.damageFlash + 0.28);
            this.world.view.shake = Math.min(9, this.world.view.shake + 3);
            this.addFloating(p.x, p.y - 30, `-${dmg}`, '#ff5a4b', 0.7, false, { category: 'normalDamage' });
            this.effect('blood', p.x, p.y, '#8a1a1a', 0.35, 18);
            this.effect('hurt_flash', p.x, p.y, '#ffffff', 0.22, 20);
            const heavyHurt = dmg >= Math.max(1, stats.maxLife * 0.18);
            this.sfx?.play(heavyHurt ? 'hurt_heavy' : 'hurt');
            this.wearEquippedArmor();
        }
        // 受伤触发：护盾与反伤都只在真实受伤后结算，并各自遵守冷却。
        for (const proc of procs) {
            if (proc.effect === 'shield') {
                const amountShield = Math.max(1, Math.round(stats.maxLife * (Number(proc.value) || 0) / 100));
                const added = this.addShield(run, 'hurt', amountShield);
                if (added > 0) {
                    p.blessingShieldUntil = this.time + 12000;
                    this.effect('barrier', p.x, p.y, '#8a9bb8', 0.8, 60);
                    this.addFloating(p.x, p.y - 44, `护盾 +${added}`, '#8a9bb8', 0.7, false, { category: 'shield' });
                }
                markBlessingProc(run.blessings, proc, this.time);
            } else if (proc.effect === 'thorns' && dmg > 0) {
                const reflected = Math.max(1, Math.round(dmg * (Number(proc.value) || 0) / 100));
                for (const m of run.monsters) {
                    if (m.dead) continue;
                    if (Math.hypot(m.x - p.x, m.y - p.y) > 170) continue;
                    this.damageMonster(run, m, [{ amount: reflected, element: 'physical' }], {
                        source: 'blessing_thorns', noChain: true,
                    });
                }
                markBlessingProc(run.blessings, proc, this.time);
            }
        }
        // 装备机制效果：受伤事件（骨架阶段注册表为空，不改变既有行为）。
        dispatchItemEffects(this, run, this.world.profile, 'onHurt', { damage: dmg }, this.time);
        // 装备荆棘反伤：固定点数反伤周围近身怪物，不触发击杀链。
        const thorns = Math.round(stats.thorns || 0);
        if (thorns > 0 && dmg > 0) {
            for (const mm of run.monsters) {
                if (mm.dead) continue;
                if (Math.hypot(mm.x - p.x, mm.y - p.y) > 170) continue;
                this.damageMonster(run, mm, [{ amount: thorns, element: 'physical' }], { source: 'thorns', noChain: true });
            }
        }
        if (p.hp <= 0) this.playerDeath(run);
        else this.tryAutoHpPotion(run);
        return dmg;
    }

    killMonster(run, m) {
        if (m.dead) return;
        m.dead = true;
        run.kills++;
        this.world.profile.kills++;
        // 机关击杀统计（仅本 run 内存，不进存档）：最近一击来自机关则计入借机关击杀。
        run.trapStats = run.trapStats || { triggers: 0, trapKills: 0 };
        if (m.lastHitBy && String(m.lastHitBy).startsWith('trap:')) run.trapStats.trapKills++;
        // 狂战击杀成长：冠军怪 + Boss 累加生命上限，仅本 run 内有效。
        if (this.world.profile?.classId === 'berserker' && (m.isChampion || m.isBoss)) {
            run.bloodbathHpPct += TUNING.passive.berserkerKillHpPerKill;
            this.refreshStats(run, true);
            this.addFloating(run.player.x, run.player.y - 44, `生命上限 +${TUNING.passive.berserkerKillHpPerKill}%`, '#ff6b5a', 0.7, false, { category: 'healResource' });
            this.sfx?.playFx?.('boss_growth');
        }
        // B1b：狂战击杀叠一层血怒，并按当前层数回复少量生命（封顶最大生命）。
        if (this.world.profile?.classId === 'berserker' && !run.player.dead) {
            this.addRage(run, 1);
            const heal = Math.max(1, Math.round(run.stats.maxLife * TUNING.passive.berserkerRageKillHealRatio * run.rageStacks / 100));
            run.player.hp = Math.min(run.stats.maxLife, run.player.hp + heal);
        }
        // 击杀回蓝：装备词条按点恢复法力，Boss/小怪统一结算。
        const manaOnKill = Math.round(run.stats.manaOnKill || 0);
        if (manaOnKill > 0 && !run.player.dead) {
            run.player.mana = Math.min(run.stats.maxMana, run.player.mana + manaOnKill);
            this.addFloating(run.player.x, run.player.y - 40, `+${manaOnKill} 法力`, '#5b9bff', 0.6, false, { category: 'healResource' });
        }
        this.effect(m.isBoss ? 'bossDeath' : 'death', m.x, m.y, m.accent || '#d6a04a', 0.7, m.radius * 2);
        if (m.onDeath) this.eliteDeathEffect(run, m);
        this.specialMonsterDeath(run, m);
        // 塞维尔：信徒被击杀治疗首领 3% 最大生命。
        if (m.summonedBy) {
            const master = run.monsters.find((x) => x.id === m.summonedBy && x.isBoss && !x.dead);
            if (master && master.key === 'sevil') {
                master.hp = Math.min(master.maxHp, master.hp + master.maxHp * 0.03);
                this.effect('heal', master.x, master.y, master.accent || '#b68cff', 0.3, 20);
            }
        }
        const xpBonus = 1 + (blessingQuery(run.blessings, 'progress.xp', { depth: run.depth }) + (run.stats.xpGain || 0)) / 100;
        const ups = addExperience(this.world.profile, Math.max(1, Math.round(m.exp * xpBonus)));
        if (ups > 0) this.levelUp(run, ups);
        this.dropLoot(run, m);
        // 击杀触发：回血与霜环各自遵守 cooldown/概率，不递归触发击杀链。
        for (const proc of collectBlessingProcs(run.blessings, 'onKill', this.time)) {
            if (proc.effect === 'heal') {
                if (run.player.deathSave?.active) { markBlessingProc(run.blessings, proc, this.time); continue; }
                const heal = Math.max(1, Math.round(run.stats.maxLife * (Number(proc.value) || 0) / 100));
                run.player.hp = Math.min(run.stats.maxLife, run.player.hp + heal);
                this.addFloating(run.player.x, run.player.y - 28, `+${heal}`, '#66e07a', 0.6, false, { category: 'healResource' });
                markBlessingProc(run.blessings, proc, this.time);
            } else if (proc.effect === 'nova') {
                const chance = proc.chance ? clamp(Number(proc.value) || 0, 0, 100) : 100;
                if (Math.random() * 100 >= chance) continue;
                const amount = 8 + this.world.profile.level * 1.5;
                this.applyAoE(run, [{ amount, element: proc.element || 'cold' }], m.x, m.y, proc.radius || 96, {
                    source: 'blessing_frost',
                });
                this.effect('nova', m.x, m.y, '#7cc8ff', 0.6, proc.radius || 96);
                markBlessingProc(run.blessings, proc, this.time);
            }
        }
        // 装备机制效果：击杀事件（骨架阶段注册表为空，不改变既有行为）。
        dispatchItemEffects(this, run, this.world.profile, 'onKill', { monster: m }, this.time);
        if (m.isBoss) {
            // 回响手册：守门者首杀与挑战层首通都只在真实击杀入口记账。
            this.awardEchoSource('guardian', m.key || m.template?.key || m.name, ECHO_RULES.guardian);
            if (run.challenge && run.quests?.mode !== QUEST_MODE.FULL) {
                this.awardEchoSource('challenge', `d${run.depth}`, ECHO_RULES.challenge);
            }
            this.bossDeath(run, m);
        }
        // 业务结算完成后发出恰好一条事实；Boss 只走 boss.killed，避免同一实体双重计数。
        if (!m.isBoss) {
            const tutorial = m.tutorialGuide === true;
            this.emitQuestFact('monster.killed', {
                monsterId: m.id,
                key: m.key || '',
                tags: Array.isArray(m.tags) ? m.tags : [],
                rank: m.isBoss ? 'boss' : m.isElite ? 'elite' : m.isChampion ? 'champion' : 'normal',
                eliteMods: (m.eliteMods || []).map((mod) => mod?.key || mod?.name || ''),
                summonedBy: m.summonedBy || '',
                questSource: m.questSource || '',
                origin: tutorial ? 'tutorial' : 'combat',
                tutorial,
            }, tutorial ? 'tutorial' : 'combat');
        }
        this.emitTest('game:kill', {
            key: m.key, elite: m.isElite, champion: m.isChampion, boss: m.isBoss,
            name: m.name, kills: run.kills,
        });
    }

    eliteDeathEffect(run, m) {
        const p = run.player;
        if (m.onDeath === 'frostNova') {
            this.effect('nova', m.x, m.y, '#7cc8ff', 0.5, 150);
            if (dist(p, m) < 160) this.damagePlayer(run, m.damage * 1.1, 'cold', m.name, { action: m.onDeath });
        } else if (m.onDeath === 'fireExplosion') {
            this.effect('lava', m.x, m.y, '#ff7a3c', 0.55, 140);
            if (dist(p, m) < 150) this.damagePlayer(run, m.damage * 1.25, 'fire', m.name, { action: m.onDeath });
        } else if (m.onDeath === 'chainBurst') {
            this.effect('charge', m.x, m.y, '#ffe36e', 0.4, 0, 0, { x2: p.x, y2: p.y });
            if (dist(p, m) < 260) this.damagePlayer(run, m.damage * 0.9, 'light', m.name, { action: m.onDeath });
        }
    }

    // 本批新怪死亡特殊事件：分裂、死亡霜环。
    specialMonsterDeath(run, m) {
        const p = run.player;
        // 血蛭群：首次死亡分裂 2 只小血蛭（40% 血 / 60% 伤害 / 移速 +10%，不再分裂）。
        if (m.key === 'leech_swarm' && !m.split) {
            const template = m.template || MONSTERS[0];
            for (let i = 0; i < 2; i++) {
                const angle = Math.random() * Math.PI * 2;
                const r = 18 + Math.random() * 16;
                const spawn = this.createMonster(template,
                    m.x + Math.cos(angle) * r, m.y + Math.sin(angle) * r,
                    run.depth, 'normal', this.rng, m.summonedBy);
                spawn.split = true;
                spawn.hp = Math.round(spawn.maxHp * 0.4);
                spawn.maxHp = spawn.hp;
                spawn.damage = Math.round(spawn.damage * 0.6);
                spawn.speed *= 1.1;
                spawn.aggroed = true;
                run.monsters.push(spawn);
                this.effect('summon', spawn.x, spawn.y, m.accent, 0.4, 16);
            }
        }
        // 霜语女妖：死亡爆 100 半径霜环 0.8 倍冰伤 + 减速 40%/1.5s。
        if (m.key === 'frost_banshee') {
            this.effect('nova', m.x, m.y, m.accent, 0.5, 100);
            if (dist(p, m) < 100 + p.radius) {
                this.damagePlayer(run, m.damage * 0.8, 'cold', m.name, { action: 'death_nova' });
                this.applyPlayerSlow(run, 0.4, 1500);
            }
        }
    }

    levelUp(run, count) {
        this.refreshStats(run);
        run.player.hp = run.stats.maxLife;
        run.player.mana = run.stats.maxMana;
        this.world.view.levelUpFlash = 1;
        this.effect('levelup', run.player.x, run.player.y, '#f2d45c', 1.2, 90);
        const profile = this.world.profile;
        const startLevel = subAttrStartLevel();
        const before = Math.max(1, profile.level - count);
        const skillGained = (Math.min(profile.level, startLevel) - Math.min(before, startLevel)) * TUNING.progression.skillPointsPerLevel;
        const attrGained = Math.max(0, totalSubAttrPoints(profile.level) - totalSubAttrPoints(before));
        const gains = [];
        if (skillGained > 0) gains.push(`${skillGained} 点技能点`);
        if (attrGained > 0) gains.push(`${attrGained} 点副属性点`);
        this.toast(`等级提升！等级 ${profile.level}，${gains.length ? `获得 ${gains.join('、')}` : '属性已成长'}。`, 'good', true);
        this.sfx?.play('levelup');
        this.queueSave();
        this.emitTest('game:levelUp', {
            level: profile.level,
            skillPoints: profile.skillPoints,
            subAttrPoints: availableSubAttrPoints(profile),
        });
        this.emitTest('game:levelup', { level: this.world.profile.level });
        // 一次升级链只发一条事实，任务系统不订阅两个大小写不同的 UI 事件。
        this.emitQuestFact('player.leveled', {
            from: Math.max(1, this.world.profile.level - count),
            to: this.world.profile.level,
            levels: count,
        }, 'combat');
    }

    refreshStats(run, silent = false) {
        const profile = this.world.profile;
        if (!profile) return;
        const buffs = run.player.buffs;
        // 每次从祝福实例全量重算，不重复追加；没有祝福时与原有属性完全一致。
        const blessings = run.blessings ? blessingStatMods(run.blessings) : [];
        // 装备变化后先取得新的技能加成，再决定当前有效光环等级。
        const baseStats = deriveStats(profile, { buffs, blessings });
        const aura = currentAura(profile, baseStats.skillBonus);
        run.stats = deriveStats(profile, {
            auraId: aura?.id,
            buffs,
            blessings,
        });
        // 挑战层玩家收益：从重新派生的属性上追加，不污染档案。
        applyChallengePlayerMods(run.stats, run.challenge);
        // 狂战击杀成长：本 run 内生命上限累计百分比点。
        if (run.bloodbathHpPct) {
            run.stats.maxLife = Math.round(run.stats.maxLife * (1 + run.bloodbathHpPct / 100));
        }
        // 装备/卸下照亮相位后立即刷新战争迷雾，无需等待下一次可见性节拍。
        if (run.map && run.player) {
            markVisibility(run.map, run.player.x, run.player.y, run.stats.revealRadius || 8.5);
        }
        // 恢复远征时只按新上限 clamp：不免费回满，也不按比例重算当前值。
        if (run.player.hp > run.stats.maxLife) run.player.hp = run.stats.maxLife;
        if (run.player.mana > run.stats.maxMana) run.player.mana = run.stats.maxMana;
        if (!silent) this.notify();
    }

    /* ------------------------------------------------------------------ */
    /* 怪物 AI                                                            */
    /* ------------------------------------------------------------------ */

    updateMonsters(run, dt, dtSec) {
        const p = run.player;
        const stats = run.stats;
        for (const m of run.monsters) {
            if (m.dead || (this.tutorial.active && !m.tutorialGuide)) continue;
            if (m.hitFlash > 0) m.hitFlash -= dt;
            // 击退位移：速度逐帧衰减，沿可行走格推移；硬直窗口内由下方 AI 跳过追击。
            if (this.time < (m.kbUntil || 0)) {
                const kres = moveCircle(run.map, m.x, m.y, (m.kbX || 0) * dtSec, (m.kbY || 0) * dtSec, m.radius);
                m.x = kres.x; m.y = kres.y;
                m.kbX = (m.kbX || 0) * 0.82;
                m.kbY = (m.kbY || 0) * 0.82;
            } else {
                m.kbX = 0; m.kbY = 0;
            }
            if (m.burn && m.burn.until > this.time) {
                m.burnTick -= dt;
                if (m.burnTick <= 0) {
                    const tickMs = TUNING.status.fire.dotTickMs;
                    m.burnTick = tickMs;
                    const dotAmount = Math.max(1, m.burn.dps * tickMs / 1000);
                    const dealt = this.damageMonster(run, m,
                        [{ amount: dotAmount, element: m.burn.element || 'fire' }],
                        { source: 'dot', quiet: true, noStatus: true });
                    if (m.dead) continue;
                    // 伤害字按聚合周期合并展示一次，避免每跳都在头顶飘数字。
                    const floatInterval = TUNING.status.fire.dotFloatIntervalMs;
                    m.burnAccum += dealt;
                    m.burnFloatTimer += tickMs;
                    if (floatInterval <= 0 || m.burnFloatTimer >= floatInterval) {
                        if (m.burnAccum > 0) {
                            const dotColor = { physical: '#e9e2d2', fire: '#ff7a3c', poison: '#5c8f3e' }[m.burn.element] || '#ff7a3c';
                            this.addFloating(m.x, m.y - m.radius - 12, `${m.burnAccum}`, dotColor, 0.6, false, { quiet: false, category: 'dotDamage' });
                        }
                        m.burnAccum = 0;
                        m.burnFloatTimer = 0;
                    }
                }
            } else if (m.burn) {
                if (m.burnAccum > 0) {
                    const dotColor = { physical: '#e9e2d2', fire: '#ff7a3c', poison: '#5c8f3e' }[m.burn.element] || '#ff7a3c';
                    this.addFloating(m.x, m.y - m.radius - 12, `${m.burnAccum}`, dotColor, 0.6, false, { quiet: false, category: 'dotDamage' });
                }
                // B1a：燃烧到期且叠层达标、引爆冷却结束，引爆为范围火伤（不对主目标二次结算，不再附着新燃烧）。
                const expireThreshold = m.isBoss ? TUNING.status.fire.bossDetonateStacks : TUNING.status.fire.detonateStacks;
                if ((m.burnStacks || 0) >= expireThreshold && this.time >= (m.burnDetonateUntil || 0)) {
                    this.detonateBurn(run, m);
                    m.burnDetonateUntil = this.time + TUNING.status.fire.detonateCooldownMs;
                }
                m.burn = null;
                m.burnTick = 0;
                m.burnAccum = 0;
                m.burnFloatTimer = 0;
                m.burnStacks = 0;
            }
            // B1a：审判标记到期清除。
            if (m.holyMark && m.holyMark.until <= this.time) m.holyMark = null;
            if (m.stunUntil > this.time) continue;
            // 击退硬直只锁普通怪追击；Boss 保留自身出招节奏。
            if (!m.isBoss && this.time < (m.kbUntil || 0)) continue;
            const d = dist(p, m);
            if (m.introTimer && m.introTimer > 0) {
                m.introTimer -= dt;
                continue;
            }
            if (!m.aggroed && d < m.aggroRange) {
                m.aggroed = true;
                // S07.1 SID14：Boss 首次进入交战才启动斩首倒计时；只发一条事实。
                if (m.isBoss && !run.bossEngaged) {
                    run.bossEngaged = true;
                    // 终章 Boss 的专属回响：交战瞬间的冷色回声与台词，不新增第二套 AI。
                    if (m.key === 'echo_shadow') {
                        this.effect('nova', m.x, m.y, '#83c7bb', 1.1, 180);
                        this.world.view.shake = Math.min(10, this.world.view.shake + 5);
                        if (m.template?.quote) this.toast(m.template.quote, 'legend', true);
                    } else {
                        // 通用 Boss 登场：金色光柱 + 地面爆发 + 震动，压迫感由 3D 光环与周身火焰环承接。
                        const bossColor = m.accent || '#f2d45c';
                        this.effect('pillar', m.x, m.y, bossColor, 1.2, 64);
                        this.effect('nova', m.x, m.y, bossColor, 0.8, 120);
                        this.world.view.shake = Math.min(10, this.world.view.shake + 4);
                    }
                    this.emitQuestFact(QUEST_FACT_TYPES.BOSS_ENGAGED, {
                        bossId: m.id,
                        bossKey: m.key || '',
                        depth: run.depth,
                    }, 'combat');
                }
                if (m.summonOnAggro && !m.summoned) {
                    m.summoned = true;
                    this.summonMinions(run, m, 2);
                }
            }
            if (!m.aggroed) continue;

            if (m.isBoss) {
                this.updateBoss(run, m, dt, dtSec, d);
                continue;
            }

            let speed = m.speed;
            if (m.slowUntil > this.time) speed *= 1 - (m.slowAmount || 0);
            if (stats.aura?.id === 'sanctuary' && m.tags.indexOf('undead') >= 0 && d < 180) speed *= 0.58;
            if (m.rootUntil > this.time) speed = 0;
            if (m.dash) {
                this.updateMonsterDash(run, m, dtSec);
                continue;
            }
            // 冲锋/钩锁前摇期间仍保持仇恨与冷却推进，但不重复触发后续普攻 AI。
            if ((m.hookWindup || 0) > 0 || (m.blinkWindup || 0) > 0) {
                if (m.hookWindup > 0) m.hookWindup -= dt;
                if (m.blinkWindup > 0) m.blinkWindup -= dt;
                continue;
            }

            const tgt = this.hateTarget(run, m);
            const tgtRadius = tgt.kind === 'ally' ? tgt.ally.radius : p.radius;
            const dx = tgt.x - m.x;
            const dy = tgt.y - m.y;
            const td = Math.hypot(dx, dy);
            const dir = norm(dx, dy);
            m.facing = dir.x >= 0 ? 1 : -1;
            // 渲染层用完整朝向驱动 GLB 转身，视觉不改变任何寻敌/攻击规则。
            m.facingDir = dir;
            const ranged = m.ai === 'ranged' || m.ai === 'caster';
            const attackRange = m.attackRange;
            // 远程怪必须先面向目标并进入出手冷却，避免怪刚进仇恨/视野就把投射物沿出生到玩家方向连成一条线。
            if (!m.attackFacing) {
                m.attackFacing = { x: dir.x, y: dir.y };
                m.attackTimer = Math.max(m.attackTimer, ranged ? 450 : 250);
            }
            let move = 0;
            if (ranged) {
                if (td > attackRange * 0.95) move = 1;
                else if (td < Math.max(60, attackRange * 0.35)) move = -0.7;
            } else if (td > attackRange) {
                move = 1;
            }
            if (move !== 0 && speed > 0) {
                const step = speed * dtSec * move;
                const res = moveCircle(run.map, m.x, m.y, dir.x * step, dir.y * step, m.radius);
                m.x = res.x;
                m.y = res.y;
            }
            m.attackTimer -= dt;
            // 禁滞只锁攻击、不锁移动：禁滞期内不出手，但仍可追击。
            const inRange = td <= attackRange + tgtRadius + 6;
            const canAct = inRange && m.attackTimer <= 0 && !(m.disableUntil > this.time);
            const meleeReach = Math.max(42, attackRange * 0.28);
            const inMeleeRange = td <= meleeReach + tgtRadius + 6;
            if (ranged) {
                // 贴脸时远程怪不能一直后撤/放空：先做近战反击，避免玩家靠近后它站着不攻击。
                if (inMeleeRange && m.attackTimer <= 0 && !(m.disableUntil > this.time)) {
                    m.castWindup = 0;
                    m.attackTimer = Math.max(850, m.attackCd * 1000);
                    this.monsterMelee(run, m, tgt);
                } else if (canAct) {
                    // 出手前 350ms 为短前摇：前摇内不再追击贴近，面向锁定到出手方向。
                    if ((m.castWindup || 0) <= 0) {
                        m.castWindup = 350;
                        m.attackFacing = { x: dir.x, y: dir.y };
                    }
                }
                if ((m.castWindup || 0) > 0) {
                    m.castWindup -= dt;
                    m.facingDir = m.attackFacing || dir;
                    if (m.castWindup <= 0) {
                        m.attackTimer = Math.max(1000, (m.attackCd * 1000) / (m.isElite ? TUNING.monster.eliteAttackSpeedMult : 1));
                        this.fireMonsterProjectile(run, m, tgt.x, tgt.y, tgt);
                    }
                }
            } else if (canAct) {
                m.attackTimer = Math.max(850, (m.attackCd * 1000) / (m.isElite ? TUNING.monster.eliteAttackSpeedMult : 1));
                this.monsterMelee(run, m, tgt);
            }
            if (m.special === 'heal') this.updateShaman(run, m, dt, d);
            if (m.special === 'charge') this.updateCharger(run, m, dt, d, dir);
            this.updateSpecialMonster(run, m, dt, d);
        }
        this.separateMonsters(run);
        run.monsters = run.monsters.filter((m) => !m.dead || m.isBoss);
    }

    monsterMelee(run, m, tgt) {
        const p = run.player;
        const hitAlly = tgt && tgt.kind === 'ally' ? tgt.ally : null;
        m.attackSeq = (m.attackSeq || 0) + 1;
        let element = m.element || 'physical';
        if (m.addElement && Math.random() < 0.5) element = m.addElement;
        const dealt = hitAlly
            ? this.damageAlly(run, hitAlly, m.damage, element, m.name)
            : this.damagePlayer(run, m.damage, element, m.name);
        if (m.lifesteal && dealt > 0) {
            m.hp = Math.min(m.maxHp, m.hp + dealt * m.lifesteal);
        }
        // 溺骸：湿寒触须命中减速 30%/2.2s（刷新不叠层）。
        if (m.key === 'drowned' && dealt > 0 && !hitAlly) {
            this.applyPlayerSlow(run, 0.3, 2200);
        }
        // 血蛭群：连中 3 次后下次命中吸血 15%，随后重置计数。
        if (m.key === 'leech_swarm') {
            m.hitStreak = (m.hitStreak || 0) + 1;
            if (m.hitStreak >= 3) {
                m.hitStreak = 0;
                m.hp = Math.min(m.maxHp, m.hp + dealt * 0.15);
                this.effect('heal', m.x, m.y, '#c23a4a', 0.3, 16);
            }
        }
        const hx = hitAlly ? hitAlly.x : p.x;
        const hy = hitAlly ? hitAlly.y : p.y;
        this.effect('claw', hx, hy, m.accent || '#d6a04a', 0.2, 20);
    }

    fireMonsterProjectile(run, m, tx, ty, tgt) {
        m.attackSeq = (m.attackSeq || 0) + 1;
        const def = m.projectileDef || { speed: 300, radius: 7, color: '#ff7a3c' };
        const dir = norm(tx - m.x, ty - m.y);
        const targetAllyId = tgt && tgt.kind === 'ally' ? tgt.ally.id : null;
        // 投射物附加效果：女妖霜刃定身、苦修者火团点燃 DoT。
        const rootMs = m.key === 'frost_banshee' ? 600 : 0;
        const burnDps = m.key === 'ash_penitent' ? m.damage * 0.25 : 0;
        this.spawnProjectile({
            x: m.x + dir.x * 16,
            y: m.y + dir.y * 16,
            vx: dir.x * def.speed,
            vy: dir.y * def.speed,
            radius: def.radius || 6,
            parts: [{ amount: m.damage * 0.85, element: m.element || 'physical' }],
            owner: 'monster',
            color: def.color || '#ff7a3c',
            ttl: 2.2,
            sourceName: m.name,
            targetAllyId,
            rootMs,
            burnDps,
            burnMs: 3000,
        });
        this.effect('spark', m.x + dir.x * 16, m.y + dir.y * 16, def.color || '#ff7a3c', 0.16, 16);
        this.sfx?.play('enemyCast');
    }

    updateShaman(run, m, dt, d) {
        m.healCd -= dt;
        if (m.healCd > 0) return;
        m.healCd = 4200;
        let healed = 0;
        for (const other of run.monsters) {
            if (other.dead || other === m) continue;
            if (dist(m, other) > 210) continue;
            if (other.hp >= other.maxHp) continue;
            other.hp = Math.min(other.maxHp, other.hp + other.maxHp * 0.14);
            healed++;
            this.effect('heal', other.x, other.y, '#7fe06e', 0.45, 20);
        }
        if (healed) {
            this.effect('heal', m.x, m.y, '#7fe06e', 0.5, 45);
            this.sfx?.play('heal');
        }
    }

    updateCharger(run, m, dt, d, dir) {
        if (m.dash) return;
        m.chargeCd -= dt;
        if (m.chargeCd > 0 || d < 110 || d > 360) return;
        const nx = m.x + dir.x * 120;
        const ny = m.y + dir.y * 120;
        if (!isWalkable(run.map, nx, ny, m.radius)) return;
        m.chargeCd = 5200;
        m.attackSeq = (m.attackSeq || 0) + 1;
        m.facingDir = { x: dir.x, y: dir.y };
        m.dash = {
            dx: dir.x,
            dy: dir.y,
            remaining: 0.34,
            speed: 360,
            hitPlayer: false,
            blocked: 0,
        };
    }

    // 本批新怪独特行为分派：周期技能 / 状态机入口；命中类效果在对应攻击/死亡钩子内结算。
    updateSpecialMonster(run, m, dt, d) {
        switch (m.key) {
            case 'drowned': this.specialDrowned(run, m, dt, d); break;
            case 'leech_swarm': this.specialLeech(run, m, dt, d); break;
            case 'ash_penitent': this.specialAsh(run, m, dt, d); break;
            case 'frost_banshee': this.specialBanshee(run, m, dt, d); break;
            case 'flayer': this.specialFlayer(run, m, dt, d); break;
            case 'mirror_stalker': this.specialMirror(run, m, dt, d); break;
            default: break;
        }
    }

    // 溺骸：低血喷腐水洼（90 半径毒伤 + 减速）；湿寒触须减速在近战命中钩子内。
    specialDrowned(run, m, dt, d) {
        m.specialCd = (m.specialCd ?? 2600) - dt;
        const hpRatio = m.hp / Math.max(1, m.maxHp);
        if (hpRatio < 0.35 && m.specialCd <= 0 && d < 320) {
            m.specialCd = 4000;
            run.telegraphs.push({
                x: run.player.x, y: run.player.y, radius: 90,
                until: this.time + 700,
                damage: m.damage * 0.7, element: 'poison',
                slow: { amount: 0.3, ms: 1600 },
                color: m.accent, sourceName: m.name,
            });
            this.effect('telegraph', run.player.x, run.player.y, m.accent, 0.7, 90);
            this.sfx?.play('enemyCast');
        }
    }

    // 血蛭群：周期无主动技能；连击吸血在近战命中钩子，分裂在死亡钩子。
    specialLeech() { /* 状态事件在命中/死亡钩子内结算 */ }

    // 灰烬苦修者：低血跪祷殉燃，1.2s 后爆火环 2.0 倍并自爆；点燃 DoT 在投射物命中钩子。
    specialAsh(run, m, dt, d) {
        if (m.doomed) {
            m.countdown -= dt;
            if (m.countdown <= 0) {
                this.effect('lava', m.x, m.y, m.accent, 0.6, 110);
                if (dist(run.player, m) < 110 + run.player.radius) {
                    this.damagePlayer(run, m.damage * 2.0, 'fire', m.name, { action: 'explosion' });
                }
                this.sfx?.play('charge');
                this.killMonster(run, m);
            }
            return;
        }
        const hpRatio = m.hp / Math.max(1, m.maxHp);
        if (hpRatio < 0.25) {
            m.doomed = true;
            m.countdown = 1200;
            this.addFloating(m.x, m.y - 26, '殉燃', '#ffb06a', 0.8, true, { category: 'status' });
        }
    }

    // 霜语女妖：每 8s 尖啸（160 半径减速 35%/2s，无伤害）；霜刃定身在投射物命中钩子，死亡霜环在死亡钩子。
    specialBanshee(run, m, dt, d) {
        m.specialCd = (m.specialCd ?? 3000) - dt;
        if (m.specialCd <= 0 && d < 160) {
            m.specialCd = 8000;
            this.effect('nova', m.x, m.y, m.accent, 0.5, 160);
            this.applyPlayerSlow(run, 0.35, 2000);
            this.sfx?.play('enemyCast');
        }
    }

    // 剥皮者：120–230 距离钩锁，0.45s 前摇后发链，命中拖近到 100 距离 +0.9 倍伤害。
    specialFlayer(run, m, dt, d) {
        if ((m.hookWindup || 0) > 0) {
            m.hookWindup -= dt;
            if (m.hookWindup <= 0) {
                m.hookWindup = 0;
                const p = run.player;
                const dir = norm(p.x - m.x, p.y - m.y);
                this.spawnProjectile({
                    x: m.x + dir.x * 18, y: m.y + dir.y * 18,
                    vx: dir.x * 420, vy: dir.y * 420,
                    radius: 10, parts: [{ amount: m.damage * 0.9, element: 'physical' }],
                    owner: 'monster', color: m.accent, ttl: 0.85, sourceName: m.name,
                    hook: true, hookPull: 100, hookX: m.x, hookY: m.y,
                });
                this.sfx?.play('charge');
            }
            return;
        }
        m.flayerCd = Math.max(0, (m.flayerCd ?? 2200) - dt);
        if (m.flayerCd <= 0 && d >= 105 && d <= 240) {
            m.flayerCd = 6500;
            m.hookWindup = 380;
            this.addFloating(m.x, m.y - 26, '钩锁', '#c9a27a', 0.7, true, { category: 'status' });
        }
    }

    // 镜影猎手：每 4s 预兆 0.4s 后闪现到侧后方（不穿墙）；镜壳反弹在受击钩子内。
    specialMirror(run, m, dt, d) {
        if (m.blinkWindup) {
            m.blinkWindup -= dt;
            if (m.blinkWindup <= 0) {
                const p = run.player;
                const back = norm(m.x - p.x, m.y - p.y);
                const side = Math.random() < 0.5 ? 1 : -1;
                const sx = -back.y * side;
                const sy = back.x * side;
                const r = 70 + Math.random() * 40;
                const nx = m.x + (back.x * 0.4 + sx * 0.6) * r;
                const ny = m.y + (back.y * 0.4 + sy * 0.6) * r;
                if (isWalkable(run.map, nx, ny, m.radius)) {
                    this.effect('blink', m.x, m.y, m.accent, 0.3, 24);
                    m.x = nx;
                    m.y = ny;
                    this.effect('blink', m.x, m.y, m.accent, 0.3, 24);
                }
            }
            return;
        }
        m.teleCd = (m.teleCd ?? 2000) - dt;
        if (m.teleCd <= 0 && d < 360) {
            m.teleCd = 4000;
            m.blinkWindup = 400;
            this.effect('nova', m.x, m.y, m.accent, 0.35, 30);
        }
    }

    updateMonsterDash(run, m, dtSec) {
        const dash = m.dash;
        if (!dash) return;
        const step = dash.speed * dtSec;
        const beforeX = m.x;
        const beforeY = m.y;
        const res = moveCircle(run.map, m.x, m.y, dash.dx * step, dash.dy * step, m.radius);
        m.x = res.x;
        m.y = res.y;
        const moved = Math.hypot(m.x - beforeX, m.y - beforeY);
        if (moved < step * 0.35) dash.blocked = (dash.blocked || 0) + dtSec;
        else dash.blocked = 0;
        if (!dash.hitPlayer && dist(run.player, m) < m.radius + run.player.radius + 8) {
            dash.hitPlayer = true;
            this.damagePlayer(run, m.damage * 1.2, m.element || 'physical', m.name, { action: 'dash' });
            this.effect('hit', run.player.x, run.player.y, '#ff7a3c', 0.3, 20);
        }
        if (dash.remaining <= 0 || dash.blocked >= 0.12) m.dash = null;
    }

    // 新 Boss 专属状态机：娥瑟琳二阶段涨潮；塞维尔信徒增伤 + 逆誓一次性大招。
    updateBossPhase(run, m, dt) {
        const hpRatio = m.hp / Math.max(1, m.maxHp);
        if (m.key === 'ethelin') {
            if (hpRatio < 0.6 && m.phase < 2) {
                m.phase = 2;
                this.addFloating(m.x, m.y - m.radius - 16, '涨潮', '#7cc8ff', 1.1, true, { category: 'status' });
                this.effect('nova', m.x, m.y, m.accent, 1.0, 120);
                // 二阶段：技能冷却 −30%（水牢半径 / 击退倍率在 zone 与普攻处按 phase 取值）。
                m.abilities.forEach((a) => { a.cooldown *= 0.7; });
            }
        } else if (m.key === 'sevil') {
            // 每名存活信徒使首领伤害 +8%，上限 5 层。
            const adds = run.monsters.filter((x) => !x.dead && x.summonedBy === m.id).length;
            m.damageMult = Math.min(5, adds) * 0.08;
            // 逆誓：40% 血触发一次，1s 前摇后全屏魔法，非致死（扣到当前生命 60% 上限）。
            if (hpRatio < 0.4 && !m.condemnUsed) {
                m.condemnUsed = true;
                m.condemnWindup = 1000;
                this.addFloating(m.x, m.y - m.radius - 16, '逆誓', '#b68cff', 1.1, true, { category: 'status' });
            }
            if (m.condemnWindup) {
                m.condemnWindup -= dt;
                if (m.condemnWindup <= 0) {
                    m.condemnWindup = 0;
                    const p = run.player;
                    const maxHit = Math.max(1, p.hp * 0.6);
                    this.damagePlayer(run, Math.min(m.damage * 1.2, maxHit), 'magic', m.name, { action: 'boss_magic' });
                    this.effect('nova', p.x, p.y, m.accent, 0.8, 200);
                    this.sfx?.play('enemyCast');
                    // 逆誓后施法加速 25%（冷却 ×0.75，仅一次）。
                    m.abilities.forEach((a) => { a.cooldown *= 0.75; });
                }
            }
        }
    }

    // 冲锋前摇结束：按配置距离/速度结算突进时长，方向沿用前摇锁定值。
    commitBossCharge(run, m) {
        const meta = m.chargeMeta || {};
        const dir = m.chargeDir || norm(run.player.x - m.x, run.player.y - m.y);
        const speed = meta.speed || 500;
        const distance = meta.distance || 260;
        m.dash = {
            dx: dir.x, dy: dir.y,
            remaining: Math.max(0.05, distance / speed),
            speed,
            hitPlayer: false,
            damage: meta.damage || m.damage * 2,
        };
        m.chargeDir = null;
        m.chargeMeta = null;
        this.effect('dash', m.x, m.y, m.accent || '#ff7a3c', 0.3, 24);
        this.sfx?.play('charge');
    }

    updateBoss(run, m, dt, dtSec, d) {
        const p = run.player;
        this.updateBossPhase(run, m, dt);
        // 冲锋前摇：锁定朝向与突进距离，前摇结束后再突进；期间不走追击/普攻 AI。
        if ((m.chargeWindup || 0) > 0) {
            m.chargeWindup -= dt;
            if (m.chargeWindup <= 0) {
                m.chargeWindup = 0;
                this.commitBossCharge(run, m);
            }
            return;
        }
        // 扇形弹幕等技能前摇：预警结束后提交弹幕，期间不走追击/普攻/其他能力。
        if (m.fanWindup) {
            if (this.time >= m.fanWindup.until) {
                const windup = m.fanWindup;
                m.fanWindup = null;
                this.commitBossFan(run, m, windup.ability);
            }
            return;
        }
        if (m.dash) {
            m.dash.remaining -= dtSec;
            const step = m.dash.speed * dtSec;
            const res = moveCircle(run.map, m.x, m.y, m.dash.dx * step, m.dash.dy * step, m.radius);
            m.x = res.x;
            m.y = res.y;
            if (!m.dash.hitPlayer && dist(p, m) < m.radius + p.radius + 10) {
                m.dash.hitPlayer = true;
                this.damagePlayer(run, m.dash.damage, 'physical', m.name, { action: 'dash' });
            }
            if (m.dash.remaining <= 0) m.dash = null;
            return;
        }
        const dir = norm(p.x - m.x, p.y - m.y);
        m.facing = dir.x >= 0 ? 1 : -1;
        m.facingDir = dir;
        const inRange = d <= m.attackRange + p.radius + 8;
        if (!inRange) {
            if (d > 70) {
                const res = moveCircle(run.map, m.x, m.y, dir.x * m.speed * dtSec, dir.y * m.speed * dtSec, m.radius);
                m.x = res.x;
                m.y = res.y;
            }
        } else {
            m.attackTimer -= dt;
            if (m.attackTimer <= 0 && !(m.disableUntil > this.time)) {
                m.attackTimer = m.attackCd * 1000;
                m.attackSeq = (m.attackSeq || 0) + 1;
                this.damagePlayer(run, m.damage * (1 + (m.damageMult || 0)), m.element || 'physical', m.name);
                this.effect('slam', p.x, p.y, m.accent || '#ff7a3c', 0.35, 45);
                this.world.view.shake = Math.min(10, this.world.view.shake + 4);
            }
        }
        const disabled = m.disableUntil > this.time;
        for (const ability of m.abilities) {
            ability.timer -= dt;
            if (ability.timer > 0) continue;
            if (disabled) { ability.timer = 300; continue; }
            if (d > 620) {
                ability.timer = 800;
                continue;
            }
            ability.timer = ability.cooldown * (0.85 + Math.random() * 0.3);
            this.triggerBossAbility(run, m, ability);
        }
    }

    triggerBossAbility(run, m, ability) {
        const p = run.player;
        m.attackSeq = (m.attackSeq || 0) + 1;
        if (ability.id === 'fan') {
            // 扇形弹幕前摇：先锁定方向并铺锥形预警，前摇结束后再发射弹幕（对齐冲锋预警口径）。
            const telegraphMs = ability.telegraph || 500;
            const baseAngle = Math.atan2(p.y - m.y, p.x - m.x);
            m.facingDir = norm(p.x - m.x, p.y - m.y);
            m.facing = m.facingDir.x >= 0 ? 1 : -1;
            const range = ability.range || ability.speed * 2.4;
            this.effect('charge_telegraph', m.x, m.y, m.accent || '#ff7a3c', telegraphMs / 1000, range,
                baseAngle, { coneHalf: (ability.spread || 1) / 2 });
            if (telegraphMs > 0) {
                m.fanWindup = { ability, until: this.time + telegraphMs };
                this.sfx?.play('enemyCast');
                return;
            }
            this.commitBossFan(run, m, ability);
        } else if (ability.id === 'summon') {
            this.summonMinions(run, m, ability.count || 3, ability.monster);
            // S07.1 SID13：每次真实援军召唤都推进一次；危险目标在控制器里判定失败。
            run.bossSummonCount = (run.bossSummonCount || 0) + 1;
            this.emitQuestFact(QUEST_FACT_TYPES.BOSS_SUMMONED, {
                bossId: m.id,
                bossKey: m.key || '',
                count: run.bossSummonCount,
                summonIndex: run.bossSummonCount,
                depth: run.depth,
            }, 'combat');
            this.sfx?.play('summon');
        } else if (ability.id === 'charge') {
            const dir = norm(p.x - m.x, p.y - m.y);
            const distance = ability.distance || 260;
            const telegraphMs = ability.telegraph || 700;
            const speed = ability.speed || 500;
            m.chargeDir = dir;
            m.chargeMeta = { distance, speed, damage: m.damage * (ability.damage || 2) };
            m.chargeWindup = telegraphMs;
            m.facingDir = dir;
            // 冲锋车道预警：前摇内显示朝向锥形危险区，射程取 ability.distance。
            this.effect('charge_telegraph', m.x, m.y, m.accent || '#ff7a3c', telegraphMs / 1000, distance,
                Math.atan2(dir.y, dir.x), { coneHalf: 20 * Math.PI / 180 });
            this.sfx?.play('enemyCast');
        } else if (ability.id === 'water_prison') {
            // 水牢：持续 3s 区域，每秒 0.35 倍冰伤并减速 40%；二阶段半径 +20%。
            const radius = (ability.radius || 90) * (m.phase === 2 ? 1.2 : 1);
            run.bossZones = run.bossZones || [];
            run.bossZones.push({
                x: p.x, y: p.y, radius,
                until: this.time + 3000,
                dps: m.damage * (ability.damage || 0.35),
                element: ability.element || 'cold',
                slow: { amount: 0.4, ms: 800 },
                sourceName: m.name,
                tick: 0,
            });
            this.effect('telegraph', p.x, p.y, m.accent, 0.7, radius);
            this.sfx?.play('enemyCast');
        } else {
            const radius = ability.radius || 150;
            run.telegraphs.push({
                x: p.x, y: p.y, radius,
                until: this.time + (ability.telegraph || 800),
                damage: m.damage * (ability.damage || 1.6),
                element: ability.element || m.element || 'physical',
                root: ability.root || 0,
                color: m.accent || '#ff7a3c',
                sourceName: m.name,
            });
            this.effect('telegraph', p.x, p.y, m.accent || '#ff7a3c', (ability.telegraph || 800) / 1000, radius);
        }
    }

    // 扇形弹幕前摇结束后真正发射弹幕；方向以触发时锁定的朝向为准。
    commitBossFan(run, m, ability) {
        const p = run.player;
        const baseAngle = Math.atan2(p.y - m.y, p.x - m.x);
        const count = ability.count || 5;
        for (let i = 0; i < count; i++) {
            const a = baseAngle + (i - (count - 1) / 2) * (ability.spread || 0.7) / count;
            this.spawnProjectile({
                x: m.x + Math.cos(a) * 26,
                y: m.y + Math.sin(a) * 26,
                vx: Math.cos(a) * (ability.speed || 320),
                vy: Math.sin(a) * (ability.speed || 320),
                radius: 8,
                parts: [{ amount: m.damage * (ability.damage || 0.9), element: ability.element || m.element || 'fire' }],
                owner: 'monster',
                color: m.accent || '#ff7a3c',
                ttl: 2.4,
                sourceName: m.name,
            });
        }
        this.sfx?.play('enemyCast');
    }

    summonMinions(run, m, count, monsterKey) {
        const existing = run.monsters.filter((x) => !x.dead && x.summonedBy === m.id).length;
        const add = Math.min(count, Math.max(0, 8 - existing));
        for (let i = 0; i < add; i++) {
            const angle = Math.random() * Math.PI * 2;
            const r = 50 + Math.random() * 70;
            const key = monsterKey || (run.depth >= 4 ? 'hellhound' : 'skeleton');
            const template = MONSTERS.find((t) => t.key === key) || MONSTERS[0];
            const spawn = {
                x: m.x + Math.cos(angle) * r,
                y: m.y + Math.sin(angle) * r,
            };
            if (!isWalkable(run.map, spawn.x, spawn.y, 14)) {
                spawn.x = m.x;
                spawn.y = m.y;
            }
            const minion = this.createMonster(template, spawn.x, spawn.y, run.depth, 'normal', this.rng, m.id);
            minion.aggroed = true;
            minion.attackTimer = Math.max(minion.attackTimer, 1000);
            minion.introTimer = Math.max(Number(minion.introTimer) || 0, 700);
            minion.until = this.time + 45000;
            run.monsters.push(minion);
            this.effect('summon', minion.x, minion.y, m.accent || '#ff7a3c', 0.5, 30);
        }
    }

    separateMonsters(run) {
        const list = run.monsters;
        for (let i = 0; i < list.length; i++) {
            const a = list[i];
            if (a.dead) continue;
            for (let j = i + 1; j < list.length; j++) {
                const b = list[j];
                if (b.dead) continue;
                if (Math.abs(a.x - b.x) > 80 || Math.abs(a.y - b.y) > 80) continue;
                const dx = b.x - a.x;
                const dy = b.y - a.y;
                const d = Math.hypot(dx, dy);
                const min = a.radius + b.radius - 4;
                if (d > 0.01 && d < min) {
                    const push = (min - d) * 0.5;
                    const nx = dx / d;
                    const ny = dy / d;
                    const ra = moveCircle(run.map, a.x, a.y, -nx * push, -ny * push, a.radius);
                    const rb = moveCircle(run.map, b.x, b.y, nx * push, ny * push, b.radius);
                    a.x = ra.x;
                    a.y = ra.y;
                    b.x = rb.x;
                    b.y = rb.y;
                }
            }
        }
    }

    wolfFollowSpot(run, slot) {
        const p = run.player;
        // 编队只跟随最近的行进方向，不随自动攻击左右切换。
        const dir = p.moveDir || p.facing;
        const side = [-40, 40, 0][slot % 3];
        const back = slot % 3 === 2 ? 112 : 64;
        return { x: p.x - dir.x * back - dir.y * side,
            y: p.y - dir.y * back + dir.x * side };
    }

    // 召唤物攻击间隔：跟随玩家攻速 buff（野性狂暴），下限 120ms。
    allyAttackInterval(run, ally) {
        return calcAllyAttackInterval(run.stats, ally);
    }

    // 召唤物移动速度：跟随玩家移速 buff，并按召唤物提速倍率放大。
    allyMoveSpeed(run, ally) {
        return calcAllyMoveSpeed(run.stats, ally);
    }

    /** 近战攻击距离：目标与盟友半径之和 + 额外缓冲。 */
    allyAttackRange(ally, target) {
        return calcAllyAttackRange(ally, target);
    }

    /**
     * 召唤物近战接战状态机：
     *  - 起手（windup>0）：锁定目标，不移动、不重新索敌，落地无视距离必中；
     *  - 冷却（attackTimer>0）：站桩等待攻击间隔，结束后再重新判断靠近还是继续攻击；
     *  - 就绪：在攻击距离内进入起手，否则交回追击。
     * hitCb(target) 在落地命中时回调。返回 'engaged' | 'moving' | 'unreachable'。
     */
    allyCombatTick(run, ally, target, dt, hitCb) {
        // 锁定目标已死/消失：清锁，交回外层重新索敌。
        if (ally.lockId != null) {
            const locked = run.monsters.find((m) => m.id === ally.lockId && !m.dead);
            if (!locked) { ally.lockId = null; ally.windup = 0; }
            else target = locked;
        }
        // 起手阶段：面向目标，前摇结束落地命中（无视距离）。
        if ((ally.windup || 0) > 0) {
            ally.windup -= dt;
            ally.facingDir = norm(target.x - ally.x, target.y - ally.y);
            ally.facing = ally.facingDir.x >= 0 ? 1 : -1;
            if (ally.windup <= 0) {
                ally.windup = 0;
                hitCb(target);
                ally.attackTimer = this.allyAttackInterval(run, ally);
                ally.lockId = null;
            }
            return 'engaged';
        }
        // 攻击间隔冷却：站桩等待，不移动、不索敌。
        if ((ally.attackTimer || 0) > 0) {
            ally.attackTimer -= dt;
            return 'engaged';
        }
        // 就绪：在攻击距离内（含容差，避免临界距离悬空不出手）进入起手锁定；否则追击目标。
        if (dist(ally, target) <= this.allyAttackRange(ally, target) + 6) {
            ally.windup = TUNING.passive.druidAllyWindupMs || 0;
            ally.lockId = target.id;
            return 'engaged';
        }
        return this.allyChaseTarget(run, ally, target, dt);
    }

    moveAlly(run, ally, goal, speed, dt, stop = 0) {
        const distance = dist(ally, goal);
        if (distance <= stop) return;
        const dir = norm(goal.x - ally.x, goal.y - ally.y);
        const step = Math.min(speed * dt / 1000, distance - stop);
        const res = moveCircle(run.map, ally.x, ally.y, dir.x * step, dir.y * step, ally.radius);
        const dx = res.x - ally.x;
        const dy = res.y - ally.y;
        ally.x = res.x;
        ally.y = res.y;
        if (Math.hypot(dx, dy) > 0.001) {
            ally.facingDir = norm(dx, dy);
            if (Math.abs(dx) > 0.001) ally.facing = dx >= 0 ? 1 : -1;
            ally.moving = true;
        }
    }

    /** 网格 BFS 寻路：返回世界坐标路径点（不含起点）；不可达或超步数返回 null。 */
    allyFindPath(run, fromX, fromY, toX, toY) {
        const map = run.map;
        const sx = Math.floor(fromX / TILE);
        const sy = Math.floor(fromY / TILE);
        const gx = Math.floor(toX / TILE);
        const gy = Math.floor(toY / TILE);
        const walkable = (tx, ty) => tx >= 0 && ty >= 0 && tx < MAP_W && ty < MAP_H
            && map.tiles[ty * MAP_W + tx] === 1;
        if (!walkable(gx, gy)) return null;
        if (sx === gx && sy === gy) return [];
        const maxNodes = 300;
        const parent = new Int32Array(MAP_W * MAP_H).fill(-1);
        const visited = new Uint8Array(MAP_W * MAP_H);
        const startKey = sy * MAP_W + sx;
        const goalKey = gy * MAP_W + gx;
        visited[startKey] = 1;
        const queue = [startKey];
        let head = 0;
        let found = false;
        while (head < queue.length && queue.length < maxNodes) {
            const ck = queue[head++];
            if (ck === goalKey) { found = true; break; }
            const cx = ck % MAP_W;
            const cy = Math.floor(ck / MAP_W);
            const nbrs = [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]];
            for (const [nx, ny] of nbrs) {
                if (!walkable(nx, ny)) continue;
                const nk = ny * MAP_W + nx;
                if (visited[nk]) continue;
                visited[nk] = 1;
                parent[nk] = ck;
                queue.push(nk);
            }
        }
        if (!found) return null;
        const cells = [];
        let ck = goalKey;
        while (ck !== -1) { cells.push(ck); ck = parent[ck]; }
        cells.reverse();
        return cells.slice(1).map((k) => ({
            x: (k % MAP_W + 0.5) * TILE,
            y: (Math.floor(k / MAP_W) + 0.5) * TILE,
        }));
    }

    /** 沿路径点移动：到达当前点、或该点已落在盟友身后（已越过）时弹出；被墙卡住时累计卡死时间交回上层重算。 */
    allyFollowPath(run, ally, pts, goal, speed, dt, stop) {
        if (!pts || pts.length === 0) {
            this.moveAlly(run, ally, goal, speed, dt, stop);
            return 'exhausted';
        }
        const speedStep = speed * dt / 1000;
        while (pts.length) {
            const next = pts[0];
            const dx = next.x - ally.x;
            const dy = next.y - ally.y;
            const d = Math.hypot(dx, dy);
            // 相对目标方向：点落在身后（已越过拐角/被推动）时直接弹出，避免朝旧点回拉拉扯。
            const goalDir = norm(goal.x - ally.x, goal.y - ally.y);
            const behind = dx * goalDir.x + dy * goalDir.y < -TILE * 0.2;
            if (d < TILE * 0.35 || behind) { pts.shift(); continue; }
            const dir = norm(dx, dy);
            const step = Math.min(speedStep, d);
            const x0 = ally.x;
            const y0 = ally.y;
            const res = moveCircle(run.map, x0, y0, dir.x * step, dir.y * step, ally.radius);
            ally.x = res.x;
            ally.y = res.y;
            const moved = Math.hypot(res.x - x0, res.y - y0);
            if (moved < step * 0.2) ally.stuckT = (ally.stuckT || 0) + dt;
            else ally.stuckT = 0;
            if (moved > 0.001) {
                ally.facingDir = norm(res.x - x0, res.y - y0);
                ally.facing = (res.x - x0) >= 0 ? 1 : -1;
                ally.moving = true;
            }
            return 'ok';
        }
        this.moveAlly(run, ally, goal, speed, dt, stop);
        return 'exhausted';
    }

    /** 无目标时回到玩家身边站位。 */
    allyFollowPlayer(run, ally, dt) {
        const p = run.player;
        const goal = this.wolfFollowSpot(run, ally.formationSlot || 0);
        const reachable = isWalkable(run.map, goal.x, goal.y, ally.radius)
            && hasLineOfSight(run.map, p.x, p.y, goal.x, goal.y);
        this.moveAlly(run, ally, reachable ? goal : p, this.allyMoveSpeed(run, ally), dt, reachable ? 6 : 60);
    }

    /**
     * 盟友追击目标：贴脸返回 'engaged'，正在接近返回 'moving'，不可达返回 'unreachable'。
     * 视线连通直接直线逼近；被墙隔开时走网格路径绕障，路径失败则交回跟随逻辑。
     */
    allyChaseTarget(run, ally, target, dt) {
        const map = run.map;
        const speed = this.allyMoveSpeed(run, ally);
        const stop = this.allyAttackRange(ally, target);
        if (dist(ally, target) <= stop + 6) { ally.stuckT = 0; return 'engaged'; }
        const stepLen = speed * dt / 1000;
        const blocked = (moved) => moved < stepLen * 0.2;
        // 视线连通：先直线逼近；若被墙卡住（视线通但移动被挡），累积卡住时间并转入网格寻路。
        const los = hasLineOfSight(map, ally.x, ally.y, target.x, target.y);
        if (los && (ally.stuckT || 0) <= 300) {
            const x0 = ally.x;
            const y0 = ally.y;
            this.moveAlly(run, ally, target, speed, dt, stop);
            const moved = Math.hypot(ally.x - x0, ally.y - y0);
            if (blocked(moved)) ally.stuckT = (ally.stuckT || 0) + dt;
            else ally.stuckT = 0;
            if (ally.stuckT > 300) ally.pathCache = null; // 下一帧转入绕障寻路
            return 'moving';
        }
        let cache = ally.pathCache;
        const emptyPts = !cache || !cache.pts || cache.pts.length === 0;
        if (!cache || cache.targetId !== target.id || this.time > cache.until || emptyPts) {
            const pts = this.allyFindPath(run, ally.x, ally.y, target.x, target.y);
            cache = { targetId: target.id, until: this.time + 1200, pts };
            ally.pathCache = cache;
        }
        if (!cache.pts) { ally.stuckT = 0; return 'unreachable'; }
        this.allyFollowPath(run, ally, cache.pts, target, speed, dt, stop);
        // 长时间卡在拐角：清掉旧路径缓存，下一帧重新 BFS，避免磨在同一组旧路径点上。
        if ((ally.stuckT || 0) > 300) { ally.pathCache = null; ally.stuckT = 0; }
        return 'moving';
    }

    separateWolves(run, wolves) {
        // 最多三只，有限轮两两分离；墙体碰撞仍由同一个移动求解负责。
        for (let pass = 0; pass < 3; pass++) {
            for (let i = 0; i < wolves.length; i++) {
                for (let j = i + 1; j < wolves.length; j++) {
                    const a = wolves[i];
                    const b = wolves[j];
                    const dx = b.x - a.x;
                    const dy = b.y - a.y;
                    const distance = Math.hypot(dx, dy);
                    const spacing = a.radius + b.radius + 28;
                    if (distance >= spacing) continue;
                    // 完全同点也必须有稳定分离方向，不能跳过零距离。
                    const angle = (a.formationSlot + b.formationSlot + 1) * 2.399963;
                    const nx = distance > 0.001 ? dx / distance : Math.cos(angle);
                    const ny = distance > 0.001 ? dy / distance : Math.sin(angle);
                    const push = (spacing - distance) / 2;
                    const ra = moveCircle(run.map, a.x, a.y, -nx * push, -ny * push, a.radius);
                    const rb = moveCircle(run.map, b.x, b.y, nx * push, ny * push, b.radius);
                    a.x = ra.x;
                    a.y = ra.y;
                    b.x = rb.x;
                    b.y = rb.y;
                }
            }
        }
    }

    updateAllies(run, dt) {
        const p = run.player;
        let allyWrite = 0;
        let wolfIdx = 0;
        for (const a of run.allies) {
            if (!(a.persistent || a.until > this.time)) continue;
            run.allies[allyWrite++] = a;
            if (a.type === 'wolf') {
                if (!Number.isInteger(a.formationSlot)) a.formationSlot = wolfIdx;
                wolfIdx++;
            }
        }
        run.allies.length = allyWrite;
        // B1b：存活狼协同：每只给玩家小幅生命回复（按存活数封顶）。
        const aliveWolves = run.allies.filter((x) => x.type === 'wolf' && x.hp > 0).length;
        run.wolfCount = aliveWolves;
        if (aliveWolves > 0 && !p.dead && p.hp < run.stats.maxLife) {
            p.hp = Math.min(run.stats.maxLife, p.hp + run.stats.maxLife * TUNING.passive.druidWolfSynergyRegen * aliveWolves * dt / 1000);
        }
        for (const a of run.allies) {
            a.moving = false;
            if (a.type === 'wolf') {
                let seen = null;
                let seenD = 440;
                let hidden = null;
                let hiddenD = 440;
                for (const m of run.monsters) {
                    if (m.dead) continue;
                    const d = Math.hypot(m.x - a.x, m.y - a.y);
                    if (hasLineOfSight(run.map, a.x, a.y, m.x, m.y)) {
                        if (d < seenD) { seenD = d; seen = m; }
                    } else if (d < hiddenD) { hiddenD = d; hidden = m; }
                }
                const target = seen || hidden;
                const wolfHpRatio = a.hp / Math.max(1, a.maxHp);
                const nearPlayer = dist(a, p) <= TUNING.passive.druidBearGuardRadius;
                if (target && (wolfHpRatio > TUNING.passive.druidWolfFleeRatio || nearPlayer)) {
                    const state = this.allyCombatTick(run, a, target, dt, (t) => {
                        a.attackSeq = (a.attackSeq || 0) + 1;
                        const packBoost = this.time < (a.packBoostUntil || 0) ? (a.packBoostMult || 1) : 1;
                        const wolfHit = Math.round(a.damage * packBoost);
                        this.damageMonster(run, t, [{ amount: wolfHit, element: 'physical' }], { source: 'wolf', noItemEffect: true });
                        // 狼咬住即嘲讽：该怪仇恨转向这只狼，狼在前分担承伤。
                        t.hateAllyId = a.id;
                        this.effect('claw', t.x, t.y, '#9ad88a', 0.18, 16);
                        // 狼攻回血：按狼本次命中伤害比例返还主人；灰血期除外。
                        if (wolfHit > 0 && !p.deathSave?.active) {
                            const heal = Math.max(1, Math.round(wolfHit * TUNING.passive.druidWolfHealRatio));
                            const before = p.hp;
                            p.hp = Math.min(run.stats.maxLife, before + heal);
                            this.queueHealFloat(run, p.hp - before);
                        }
                    });
                    if (state === 'unreachable') {
                        this.allyFollowPlayer(run, a, dt);
                    }
                } else {
                    this.allyFollowPlayer(run, a, dt);
                }
            } else if (a.type === 'sage') {
                this.moveAlly(run, a, p, 110, dt, 70);
                this.wardenAutoLava(run, a);
            } else if (a.type === 'bear') {
                // 巨熊：自主索敌，残血回撤跟随；死亡由召唤冷却/召回逻辑处理。
                let seen = null;
                let seenD = 460;
                let hidden = null;
                let hiddenD = 460;
                for (const m of run.monsters) {
                    if (m.dead) continue;
                    const d = Math.hypot(m.x - a.x, m.y - a.y);
                    if (hasLineOfSight(run.map, a.x, a.y, m.x, m.y)) {
                        if (d < seenD) { seenD = d; seen = m; }
                    } else if (d < hiddenD) { hiddenD = d; hidden = m; }
                }
                const target = seen || hidden;
                const bearHpRatio = a.hp / Math.max(1, a.maxHp);
                const fleeRatio = TUNING.passive.druidBearFleeRatio;
                const nearPlayer = dist(a, p) <= TUNING.passive.druidBearGuardRadius;
                // 脱战回血：停止受击超过延迟后，每秒按最大生命比例回复。
                const sinceHit = this.time - (a.lastHitAt || 0);
                if (sinceHit >= TUNING.passive.druidBearRegenDelayMs && a.hp < a.maxHp) {
                    a.hp = Math.min(a.maxHp, a.hp + a.maxHp * TUNING.passive.druidBearRegenRatio * dt / 1000);
                }
                // 残血回撤只发生在离玩家较远时；回到玩家身边半径内则照常进攻范围内敌人。
                if (target && (bearHpRatio > fleeRatio || nearPlayer)) {
                    const state = this.allyCombatTick(run, a, target, dt, (t) => {
                        this.damageMonster(run, t, [{ amount: a.damage, element: 'physical' }], { source: 'bear' });
                        t.hateAllyId = a.id;
                        this.effect('claw', t.x, t.y, '#c98a5a', 0.18, 16);
                    });
                    if (state === 'unreachable') {
                        this.allyFollowPlayer(run, a, dt);
                    }
                } else {
                    this.allyFollowPlayer(run, a, dt);
                }
            } else if (a.type === 'spirit') {
                // 自然精灵：跟随玩家，阶段性治疗低生命目标（玩家或召唤物）。
                this.moveAlly(run, a, p, this.allyMoveSpeed(run, a), dt, 60);
                a.healCd = Math.max(0, (a.healCd || 0) - dt);
                if (a.healCd <= 0) {
                    a.healCd = 1600;
                    const targets = [p, ...run.allies.filter((x) => x !== a && x.hp > 0)];
                    const weakest = targets.slice().sort((x, y) => (x.hp / Math.max(1, x.maxHp || 1)) - (y.hp / Math.max(1, y.maxHp || 1)))[0];
                    if (weakest && weakest.hp / Math.max(1, weakest.maxHp || 1) < 0.7) {
                        weakest.hp = Math.min(weakest.maxHp || weakest.hp + a.healAmount, weakest.hp + a.healAmount);
                        this.effect('spark', weakest.x, weakest.y, '#c9ffb8', 0.25, 18);
                    }
                }
            } else if (a.type === 'holy_hammer') {
                // 环绕圣锤：绕玩家公转，触碰造成圣光伤害并叠加玩家减伤。
                a.angle += a.orbitSpeed * dt;
                a.x = p.x + Math.cos(a.angle) * a.orbitRadius;
                a.y = p.y + Math.sin(a.angle) * a.orbitRadius;
                a.touchCd = Math.max(0, (a.touchCd || 0) - dt);
                if (a.touchCd <= 0) {
                    for (const m of run.monsters) {
                        if (m.dead || dist(a, m) > m.radius + a.radius + 4) continue;
                        a.touchCd = 320;
                        a.stacks = Math.min(3, (a.stacks || 0) + 1);
                        this.damageMonster(run, m, [{ amount: a.damage, element: 'holy' }], { source: 'holy_ward', quiet: true });
                        this.effect('spark', m.x, m.y, '#ffe9a8', 0.16, 16);
                        break;
                    }
                }
            }
        }
        this.separateWolves(run, run.allies.filter((ally) => ally.type === 'wolf'));
    }

    // 守望自动熔岩：不耗蓝，等级取熔岩技能 −1（下限 1），冷却 = 玩家熔岩冷却 ×2。
    wardenAutoLava(run, a) {
        const profile = this.world.profile;
        const lavaSkill = getClass(profile.classId).skills.find((s) => s.id === 'lava_burst');
        if (!lavaSkill) return;
        if (this.time < (a.lavaCd || 0)) return;
        let target = null;
        let best = 520;
        for (const m of run.monsters) {
            if (m.dead) continue;
            const d = Math.hypot(m.x - a.x, m.y - a.y);
            if (d < best) { best = d; target = m; }
        }
        if (!target) return;
        const wardenRank = Math.max(1, (profile.skills.lava_burst || 0) - TUNING.passive.druidWardenLevelOffset);
        const wardenCdMult = TUNING.passive.druidWardenCdMult || 1;
        a.lavaCd = this.time + lavaSkill.cooldown * wardenCdMult;
        const parts = this.skillDamageParts(lavaSkill, wardenRank);
        this.applyAoE(run, parts, target.x, target.y, lavaSkill.radius || 82, { source: 'warden_lava' });
        this.effect('magma_burst', target.x, target.y, lavaSkill.color || '#ff7a3c', 2.0, lavaSkill.radius || 82);
    }

    /* ------------------------------------------------------------------ */
    /* 投射物 / 区域 / 特效                                               */
    /* ------------------------------------------------------------------ */

    spawnProjectile(opts) {
        const run = this.world.run;
        if (!run || run.projectiles.length > 180) return;
        run.projectiles.push({
            id: uid('p'),
            x: opts.x,
            y: opts.y,
            vx: opts.vx,
            vy: opts.vy,
            radius: opts.radius || 7,
            parts: opts.parts || [],
            owner: opts.owner || 'player',
            color: opts.color || '#ff7a3c',
            ttl: opts.ttl || 1.8,
            maxTtl: opts.ttl || 1.8,
            pierce: opts.pierce || 0,
            splash: opts.splash || 0,
            slow: opts.slow || 0,
            slowDuration: opts.slowDuration || 0,
            root: opts.root || 0,
            dot: opts.dot || 0,
            dotDuration: opts.dotDuration || 0,
            undeadMultiplier: opts.undeadMultiplier || 0,
            sourceSkill: opts.sourceSkill || '',
            sourceName: opts.sourceName || '',
            targetAllyId: opts.targetAllyId || null,
            hit: new Set(),
            hitPlayer: false,
            hitAlly: false,
        });
    }

    updateProjectiles(run, dtSec) {
        const p = run.player;
        let projWrite = 0;
        for (const proj of run.projectiles) {
            proj.ttl -= dtSec;
            if (proj.ttl <= 0) continue;
            const fromX = proj.x;
            const fromY = proj.y;
            proj.x += proj.vx * dtSec;
            proj.y += proj.vy * dtSec;
            if ((proj.sourceSkill === 'basic' && !hasLineOfSight(run.map, fromX, fromY, proj.x, proj.y))
                || !isWalkable(run.map, proj.x, proj.y, 3)) {
                if (proj.owner === 'player' && proj.splash) {
                    this.applyAoE(run, proj.parts, proj.x, proj.y, proj.splash, { source: proj.sourceSkill });
                    this.effect(proj.sourceSkill === 'fireball' ? 'fireball_burst' : 'lava', proj.x, proj.y, proj.color, 2.2, proj.splash);
                }
                continue;
            }
            if (proj.owner === 'player') {
                let removed = false;
                for (const m of run.monsters) {
                    if (m.dead || proj.hit.has(m.id)) continue;
                    const reach = m.radius + proj.radius;
                    const hx = m.x - proj.x;
                    const hy = m.y - proj.y;
                    if (hx * hx + hy * hy > reach * reach) continue;
                    proj.hit.add(m.id);
                    this.damageMonster(run, m, proj.parts, {
                        source: proj.sourceSkill,
                        undeadMultiplier: proj.undeadMultiplier,
                        slow: proj.slow,
                        slowDuration: proj.slowDuration,
                        root: proj.root,
                    });
                    if (proj.dot) {
                        m.burn = { dps: proj.dot, until: this.time + proj.dotDuration, element: proj.parts[0]?.element || 'poison' };
                        m.burnAccum = 0;
                        m.burnFloatTimer = 0;
                    }
                    if (proj.splash) {
                        this.applyAoE(run, proj.parts, proj.x, proj.y, proj.splash, { source: proj.sourceSkill, exclude: m.id });
                        this.effect(proj.sourceSkill === 'fireball' ? 'fireball_burst' : 'lava', proj.x, proj.y, proj.color, 2.2, proj.splash);
                        removed = true;
                        break;
                    }
                    if (proj.pierce > 0) proj.pierce--;
                    else removed = true;
                    if (removed) break;
                }
                if (removed) continue;
            } else {
                // 机关弹道（owner 'trap'）：玩家与怪物都可被命中，便于引怪借环境输出。
                const trapHostile = proj.owner === 'trap';
                if (trapHostile) {
                    for (const m of run.monsters) {
                        if (m.dead || proj.hit.has(m.id)) continue;
                        const reach = m.radius + proj.radius;
                        const hx = m.x - proj.x;
                        const hy = m.y - proj.y;
                        if (hx * hx + hy * hy > reach * reach) continue;
                        proj.hit.add(m.id);
                        const trapMult = monsterTrapMult(m);
                        const mPart = { ...proj.parts[0], amount: Math.max(1, Math.round((proj.parts[0]?.amount || 8) * trapMult)) };
                        this.damageMonster(run, m, [mPart], {
                            source: proj.sourceSkill,
                            noChain: true,
                        });
                        this.effect('hit', proj.x, proj.y, proj.color, 0.25, 16);
                        break;
                    }
                }
                const part = proj.parts[0];
                const hitAlly = !proj.hitAlly ? this.allyById(run, proj.targetAllyId) : null;
                if (hitAlly) {
                    const ax = hitAlly.x - proj.x;
                    const ay = hitAlly.y - proj.y;
                    const areach = hitAlly.radius + proj.radius;
                    if (ax * ax + ay * ay < areach * areach) {
                        proj.hitAlly = true;
                        this.damageAlly(run, hitAlly, part ? part.amount : 8, part ? part.element : 'physical', proj.sourceName, 'projectile');
                        this.effect('hit', proj.x, proj.y, proj.color, 0.25, 18);
                        continue;
                    }
                }
                if (!proj.hitPlayer) {
                    const px = p.x - proj.x;
                    const py = p.y - proj.y;
                    const reach = p.radius + proj.radius;
                    if (px * px + py * py < reach * reach) {
                        proj.hitPlayer = true;
                        const isTrap = proj.owner === 'trap';
                        this.damagePlayer(run, part ? part.amount : 8, part ? part.element : 'physical', proj.sourceName,
                            { isTrap, action: proj.sourceSkill || 'projectile' });
                        if (proj.rootMs) p.rootUntil = this.time + proj.rootMs;
                        if (proj.burnDps) this.applyPlayerBurn(run, proj.burnDps, proj.burnMs || 3000, part ? part.element : 'fire');
                        if (proj.hook) {
                            const hx = proj.hookX ?? proj.x;
                            const hy = proj.hookY ?? proj.y;
                            const hdx = p.x - hx;
                            const hdy = p.y - hy;
                            const hd = Math.hypot(hdx, hdy) || 1;
                            const pull = proj.hookPull || 100;
                            // 分步位移并做碰撞：隔墙命中时停在墙前，不再把玩家直接写进墙内。
                            const steps = 8;
                            for (let i = 0; i < steps; i++) {
                                const moved = moveCircle(
                                    run.map, p.x, p.y,
                                    (hdx / hd) * pull / steps, (hdy / hd) * pull / steps, p.radius,
                                );
                                p.x = moved.x;
                                p.y = moved.y;
                                if (moved.blocked) break;
                            }
                            this.effect('charge', p.x, p.y, proj.color, 0.3, 0, 0, { x2: hx, y2: hy });
                        }
                        this.effect('hit', proj.x, proj.y, proj.color, 0.25, 18);
                        continue;
                    }
                }
            }
            run.projectiles[projWrite++] = proj;
        }
        run.projectiles.length = projWrite;
    }

    // Boss 持续区域（水牢等）：玩家在区域内周期结算 DoT 与减速。
    updateBossZones(run, dt, dtSec) {
        const p = run.player;
        const zones = run.bossZones || [];
        let zoneWrite = 0;
        for (const z of zones) {
            if (this.time < z.until) {
                zones[zoneWrite++] = z;
                const dx = p.x - z.x;
                const dy = p.y - z.y;
                const reach = z.radius + p.radius;
                if (dx * dx + dy * dy <= reach * reach) {
                    z.tick -= dt;
                    if (z.tick <= 0) {
                        z.tick = 1000;
                        this.damagePlayer(run, z.dps, z.element, z.sourceName, { action: z.type || 'zone' });
                        this.effect('nova', z.x, z.y, '#7cc8ff', 0.3, z.radius);
                    }
                    if (z.slow) this.applyPlayerSlow(run, z.slow.amount, z.slow.ms);
                }
            }
        }
        zones.length = zoneWrite;
        run.bossZones = zones;
    }

    updateTelegraphs(run, dt) {
        const p = run.player;
        let teleWrite = 0;
        for (const t of run.telegraphs) {
            // 暴风雪等玩家脱手区域由 updateBlizzard 独立管理，不属于敌人落地预警，
            // 这里跳过，避免把缺 until/damage 的区域当成过期预警结算玩家伤害。
            if (t.type === 'blizzard') {
                run.telegraphs[teleWrite++] = t;
                continue;
            }
            if (this.time < t.until) {
                run.telegraphs[teleWrite++] = t;
                continue;
            }
            this.effect('lava', t.x, t.y, t.color, 0.45, t.radius);
            const tx = p.x - t.x;
            const ty = p.y - t.y;
            const reach = t.radius + p.radius;
            if (tx * tx + ty * ty <= reach * reach) {
                this.damagePlayer(run, t.damage, t.element, t.sourceName, { action: t.type || 'telegraph' });
                if (t.root) p.rootUntil = this.time + t.root;
                if (t.slow) this.applyPlayerSlow(run, t.slow.amount, t.slow.ms);
            }
            this.world.view.shake = Math.min(12, this.world.view.shake + 4);
            this.sfx?.play('slam');
        }
        run.telegraphs.length = teleWrite;
    }

    /**
     * 地牢机关帧更新：推进状态机 → 预警/激活 fx → 结算玩家/怪物伤害。
     * 机关打玩家走 damagePlayer（闪避/格挡/防御/元素减免/飘字/死亡来源）；
     * 机关打怪物走 damageMonster，击杀归 killMonster 正常掉宝计杀。
     */
    updateTraps(run, dt) {
        const traps = run.traps || [];
        if (!traps.length) return;
        const p = run.player;
        const ctx = { player: p, monsters: run.monsters || [], map: run.map, interactables: run.interactables || [] };
        for (const trap of traps) {
            // 奖励机关（治愈泉眼）：常驻站入回血，不参与预警/冷却/伤害链路。
            if (trap.reward) {
                this.updateRewardTrap(run, trap);
                continue;
            }

            const events = updateTrap(trap, this.time, dt, ctx);
            run.trapStats = run.trapStats || { triggers: 0, trapKills: 0 };
            for (const ev of events) {
                if (ev.event === 'telegraph') {
                    // 视野外不播预警，避免隔墙剧透；提示音同样只在可见时触发。
                    if (trap.visible) {
                        const fxPos = trap.kind === 'falling_rock' ? rockLanding(trap, run.rng) : trap;
                        this.effect(trap.fxTelegraph, fxPos.x, fxPos.y, trap.color,
                            trap.telegraphMs / 1000, trap.radius);
                        this.sfx?.play(trap.sfxTelegraph);
                    }
                } else if (ev.event === 'enterActive') {
                    run.trapStats.triggers++;
                    if (trap.visible || trap.dot) {
                        const fxPos = trap.kind === 'falling_rock' ? rockLanding(trap, run.rng) : trap;
                        this.effect(trap.fxActive, fxPos.x, fxPos.y, trap.color,
                            trap.activeMs / 1000, trap.radius);
                    }
                    this.sfx?.play(trap.sfxActive);
                    // 定向壁弩：active 瞬间朝朝向发一支可闪避/格挡的机关弹道。
                    if (trap.projectile) this.fireTrapProjectile(run, trap);
                }
            }

            if (trap.state !== 'active') continue;
            const targets = activeTargets(trap, ctx, this.time);

            // 玩家结算：标记 isTrap，死亡来源记机关名；走统一受击链路。
            for (const unit of targets.players) {
                // 纯减速地面（冰面）：不扣血，只挂减速。
                if (trap.noDamage) {
                    if (trap.slow) this.applyPlayerSlow(run, trap.slow, trap.activeMs);
                    continue;
                }
                const sourceName = `机关 · ${trap.label}`;
                this.damagePlayer(run, trap.playerDamage, trap.element, sourceName, { isTrap: true, action: `trap:${trap.kind}` });
                // 踩发型短硬直：计入现有受控时长，不叠加超长控制。
                if (trap.stunMs && !trap.dot) {
                    p.rootUntil = Math.max(p.rootUntil || 0, this.time + trap.stunMs);
                }
                // 毒素/火区 DoT 附带减速，刷新但不叠层。
                if (trap.slow) this.applyPlayerSlow(run, trap.slow, trap.activeMs);
                // 毒系机关给玩家挂持续毒素 DoT（离开后短暂残留）。
                if (trap.element === 'poison' && trap.dot) {
                    this.applyPlayerBurn(run, Math.max(1, Math.round(trap.playerDamage * 0.6)), 1500, 'poison');
                }
            }

            // 怪物结算：机关对怪伤害按档位 + Boss/精英减免；击杀仍归 killMonster。
            for (const m of targets.monsters) {
                if (trap.noDamage) {
                    // 冰面对怪同样只减速。
                    if (trap.slow && !monsterImmuneToTrapControl(m)) {
                    m.slowUntil = Math.max(m.slowUntil || 0, this.time + trap.activeMs);
                    m.slowAmount = Math.max(m.slowAmount || 0, trap.slow);
                }
                continue;
                }
                const mult = monsterTrapMult(m);
                const amount = Math.max(1, Math.round(trap.monsterDamage * mult));
                this.damageMonster(run, m, [{ amount, element: trap.element }], {
                    source: `trap:${trap.kind}`,
                    noChain: true,
                    quiet: trap.dot,
                });
                // Boss/精英免疫机关硬直；普通怪只给极短打断。
                if (trap.stunMs && !monsterImmuneToTrapControl(m) && !trap.dot) {
                    m.stunUntil = Math.max(m.stunUntil || 0, this.time + trap.stunMs * 0.6);
                }
                // 毒系机关给怪挂毒素 DoT。
                if (trap.element === 'poison' && trap.dot) {
                    m.burn = { dps: Math.max(1, Math.round(trap.monsterDamage * 0.6)), until: this.time + 1500, element: 'poison' };
                    m.burnAccum = 0;
                    m.burnFloatTimer = 0;
                }
            }
        }
    }

    /** 奖励机关：治愈泉眼站入按最大生命比例回血，与药水/再生互补。 */
    updateRewardTrap(run, trap) {
        const p = run.player;
        if (!p || p.dead) return;
        const stats = run.stats;
        if (!stats || stats.maxLife <= 0) return;
        if (!unitInRadius(trap, p)) return;
        if (p.hp >= stats.maxLife) return;
        // 按秒回血：healRatioPerSec 为每秒比例，帧换算。
        const dtSec = Math.min(0.5, (run.frameDtSec || 0.016));
        const heal = Math.max(1, Math.round(stats.maxLife * trap.healRatioPerSec * dtSec));
        const before = p.hp;
        p.hp = Math.min(stats.maxLife, before + heal);
        this.queueHealFloat(run, p.hp - before);
        if (trap.visible) this.effect(trap.fxActive, trap.x, trap.y, trap.color, 0.4, trap.radius);
    }

    /** 壁弩定向弹道：owner 非 player，命中玩家走 damagePlayer；不主动索敌怪物。 */
    fireTrapProjectile(run, trap) {
        const speed = trap.projSpeed || 260;
        const ttl = (trap.projRange || 360) / speed;
        const len = Math.hypot(trap.dirX || 1, trap.dirY || 0) || 1;
        this.spawnProjectile({
            x: trap.x + (trap.dirX / len) * 16,
            y: trap.y + (trap.dirY / len) * 16,
            vx: (trap.dirX / len) * speed,
            vy: (trap.dirY / len) * speed,
            radius: 8,
            parts: [{ amount: trap.playerDamage, element: trap.element }],
            owner: 'trap',
            color: trap.color,
            ttl,
            pierce: 0,
            splash: 0,
            sourceSkill: `trap:${trap.kind}`,
            sourceName: `机关 · ${trap.label}`,
            trapId: trap.id,
            // 机关弹道同样可伤到怪物（可利用）：标记供投射物链路识别。
            trapHostile: true,
        });
    }

    effect(type, x, y, color, ttl, radius = 30, angle = 0, extra = {}) {
        const run = this.world.run;
        if (!run) return;
        if (run.effects.length > 220) run.effects.shift();
        // 仅记录最近一次触发时间，供预览自测确认视觉事件确实发生，不参与玩法。
        if (!run.lastEffects) run.lastEffects = Object.create(null);
        run.lastEffects[type] = this.time;
        run.effects.push({
            id: uid('e'),
            type,
            x,
            y,
            color: color || '#ffffff',
            ttl: ttl * 1000,
            maxTtl: ttl * 1000,
            radius: radius || 30,
            angle,
            ...extra,
        });
    }

    updateEffects(run, dt) {
        for (const e of run.effects) e.ttl -= dt;
        compactInPlace(run.effects, (e) => e.ttl > 0);
        for (const f of run.floating) {
            f.ttl -= dt;
            f.age = (f.age || 0) + dt;
            // 上抛抛物线：先上冲到顶点再回落（拱线 4p(1-p)，p=0.5 到顶）。
            const p = Math.max(0, Math.min(1, f.age / f.maxTtl));
            f.rise = (f.apex || 30) * 4 * p * (1 - p);
            const t = f.age / 1000;
            f.xOff = (f.dx || 0) + (f.vX || 0) * t;
        }
        compactInPlace(run.floating, (f) => f.ttl > 0);
        if (run.healFloat && this.time - run.healFloat.born >= HEAL_FLOAT_MERGE_MS) {
            this.flushHealFloat(run);
        }
    }

    /**
     * 伤害回血飘字入队：只累计实际回复的生命（已按生命上限截断），
     * HEAL_FLOAT_MERGE_MS 窗口内同一批多次回血合并为一条；冲刷时实际回血超过
     * HEAL_FLOAT_MIN_POINTS 才显示，避免小额高频吸血刷屏。
     */
    queueHealFloat(run, healed, now = this.time) {
        if (!run || !(healed > 0)) return;
        const pending = run.healFloat;
        if (pending && now - pending.born < HEAL_FLOAT_MERGE_MS) {
            pending.amount += healed;
            return;
        }
        if (pending) this.flushHealFloat(run);
        run.healFloat = { amount: healed, born: now };
    }

    /** 冲刷待显示的伤害回血飘字；返回本次显示的整数回复量（0 表示未显示）。 */
    flushHealFloat(run) {
        const pending = run?.healFloat;
        if (!pending) return 0;
        run.healFloat = null;
        const amount = Math.round(pending.amount || 0);
        if (amount <= HEAL_FLOAT_MIN_POINTS) return 0;
        const p = run.player;
        if (!p) return 0;
        this.addFloating(p.x, p.y - 26, `+${amount}`, '#66e07a', 0.7, false, { category: 'healResource' });
        return amount;
    }

    addFloating(x, y, text, color, ttl = 0.7, crit = false, opts = {}) {
        const run = this.world.run;
        if (!run) return;
        // 玩家在「设置」里按类别关闭的飘字直接跳过；未标注类别一律显示，安全降级。
        if (!isFloatingEnabled(this.world.profile, opts.category)) return;
        // 同锚点短时间内多条数字：左右交替错开 + 纵向分层，避免暴击字符全部叠到一起。
        // 一遍扫描同时算出近邻条数，顺带做纯数字跳字的刷屏抑制。
        let near = 0;
        for (const f of run.floating) {
            if (Math.hypot(f.x - x, f.y - y) < 12) near++;
        }
        const numeric = /^[+-]?\d+%?$/.test(String(text).trim());
        if (numeric && !crit && opts.quiet !== false && near >= 5) return;
        if (run.floating.length > 80) run.floating.shift();
        const side = near % 2 ? 1 : -1;
        const dx = side * (7 + near * 5);
        const vX = (Math.random() - 0.5) * 8;
        run.floating.push({
            id: uid('f'),
            x, y,
            text,
            color,
            ttl: Math.max(ttl, crit ? 1.8 : 1.6) * 1000,
            maxTtl: Math.max(ttl, crit ? 1.8 : 1.6) * 1000,
            age: 0,
            rise: 0,
            dx,
            vX,
            xOff: dx,
            yOff: -near * 7,
            apex: crit ? 44 : 30,
            speed: crit ? 24 : 20,
            crit,
            style: opts.style || null,
        });
    }

    updateGroundItems(run, dt) {
        for (const g of run.groundItems) {
            g.born += dt;
        }
        if (run.groundItems.length > 90) {
            // 任务收集物受保护，不随普通地面物的 90 件上限淘汰。
            let overflow = run.groundItems.length - 90;
            for (let i = 0; i < run.groundItems.length && overflow > 0;) {
                if (run.groundItems[i].questPickup) { i++; continue; }
                run.groundItems.splice(i, 1);
                overflow--;
            }
        }
    }

    updateRegen(run, dtSec) {
        const p = run.player;
        const stats = run.stats;
        if (p.hp > 0 && p.hp < stats.maxLife && !p.deathSave?.active) p.hp = Math.min(stats.maxLife, p.hp + stats.lifeRegen * dtSec);
        // 体力按最大生命值折算：跑动消耗 = 最大生命 × 1% + 每秒固定 5 点，停下后按生命比例回复；0 后不再进入跑动。
        const staminaMax = sprintStaminaMax(stats);
        if (p.sprinting && (p.stamina || 0) > 0) {
            const drain = stats.maxLife * TUNING.player.sprintDrainLifeRatioPerSec
                + TUNING.player.sprintDrainFlatPerSec;
            p.stamina = Math.max(0, p.stamina - drain * dtSec);
            if (p.stamina <= 0) {
                p.stamina = 0;
                p.sprinting = false;
                p.sprintLocked = true;
            }
        } else {
            p.stamina = Math.min(staminaMax, (p.stamina || 0) + stats.maxLife * TUNING.player.sprintRegenLifeRatioPerSec * dtSec);
            if (p.stamina >= staminaMax) p.sprintLocked = false;
        }
        if (p.mana < stats.maxMana) {
            const mpRegen = stats.manaRegen + stats.maxMana * ((stats.manaRegenPercent || 0) / 100);
            p.mana = Math.min(stats.maxMana, p.mana + mpRegen * dtSec);
        }
        // 怪物附加的 DoT（火团点燃等）：直接扣血，灰血期地板锁 1。
        if (p.burn && p.burn.until > this.time) {
            const floorHp = p.deathSave?.active ? 1 : 0;
            const before = p.hp;
            p.hp = Math.max(floorHp, p.hp - p.burn.dps * dtSec);
            diagnostics?.direct('monster', 'burn', p.burn.element, before, p.hp, p.burn.dps * dtSec);
        } else {
            p.burn = null;
        }
        // 狂战灰血：吸血回到 30% 转红血；超时未达则死亡。
        if (p.deathSave?.active) {
            const ratio = p.hp / Math.max(1, stats.maxLife);
            if (ratio >= TUNING.passive.berserkerReviveRatio) {
                p.deathSave.active = false;
                p.deathSave.fadeUntil = this.time + 1200;
                this.addFloating(p.x, p.y - 30, '血战稳住', '#66e07a', 0.9, true, { category: 'status' });
            } else if (this.time > p.deathSave.until) {
                diagnostics?.direct('player', 'grayblood_expire', 'physical', p.hp, 0, p.hp);
                p.hp = 0;
                this.playerDeath(run);
            }
        }
    }

    updateCamera(run, dtSec) {
        const k = Math.min(1, dtSec * 7);
        run.camera.x += (run.player.x - run.camera.x) * k;
        run.camera.y += (run.player.y - run.camera.y) * k;
    }

    updatePrompt(run) {
        const p = run.player;
        const w = this.world;
        let prompt = '';
        let canPickup = false;
        const top = this.interactCandidates(run)[0];
        if (top && top.type === 'object') {
            prompt = `按 F 交互：${this.interactLabel(top.target)}`;
            // 触屏交互按钮只由 canPickup 控制显隐；对象与地面物共享同一按钮。
            canPickup = true;
        } else if (top && top.type === 'portal') {
            prompt = '按 F / 点击传送门 进入下一层';
        } else if (top && top.type === 'ground') {
            prompt = `按 F 拾取：${top.ground.item.name}`;
            canPickup = true;
        } else if (run.exitActive && (run.quests?.mode !== QUEST_MODE.FULL || run.cleared === true)) {
            const d = Math.hypot(p.x - run.map.exit.x, p.y - run.map.exit.y);
            if (d < 110) prompt = '按 F / 点击传送门 进入下一层';
        }
        w.view.prompt = prompt;
        w.view.canPickup = canPickup;
    }

    /**
     * 交互对象的可发现提示：沿用现有特效渲染，不新增渲染器分支。
     * 只对当前可用、玩家视线内的主线对象做低频闪烁，避免额外负担。
     */
    updateQuestCues(run, dt) {
        if (run.quests?.mode !== QUEST_MODE.FULL) return;
        this.questCueTimer += dt;
        if (this.questCueTimer < 900) return;
        this.questCueTimer = 0;
        const p = run.player;
        for (const target of run.interactables || []) {
            if (!target.available || target.state !== 'idle') continue;
            if (Math.hypot(target.x - p.x, target.y - p.y) > 640) continue;
            if (!hasLineOfSight(run.map, p.x, p.y, target.x, target.y)) continue;
            const brazier = target.kind === QUEST_MAIN_D1.brazierKind;
            const anchor = target.kind === 'seal_anchor';
            const spire = target.kind === 'rift_spire';
            this.effect('spark', target.x, target.y - (anchor ? 10 : spire ? 14 : brazier ? 12 : 0),
                anchor ? '#ffd27a' : spire ? '#7ff4e0' : brazier ? '#ffb45c' : '#83c7bb',
                0.5, anchor ? 18 : spire ? 20 : brazier ? 16 : 22);
        }
    }

    /* ------------------------------------------------------------------ */
    /* 掉落 / 拾取                                                        */
    /* ------------------------------------------------------------------ */

    /** 首局黄金十分钟的一次性里程碑；旧档或异常对象按未触发处理。 */
    openingMilestones(profile = this.world.profile) {
        if (!profile) return null;
        if (!profile.milestones || typeof profile.milestones !== 'object') {
            profile.milestones = { version: 1, firstMagicDrop: false, firstBlessing: false, firstGuardian: false };
        }
        return profile.milestones;
    }

    /** 首局保底装备必须当前角色可立即装备；失败时回退到无职业限制的戒指。 */
    rollOpeningEquip(run, rarity, tier, ilvl) {
        const profile = this.world.profile;
        if (!profile) return null;
        const rng = run?.rng || this.rng;
        const cap = Math.min(99, Math.max(3, profile.level + 6));
        const baseIlvl = clamp(Math.round(Number(ilvl) || 1), 1, cap);
        for (let attempt = 0; attempt < 24; attempt++) {
            const item = rollDropItem(rng, { ilvl: baseIlvl, rarity, mf: 0, tier });
            if (canEquip(item, profile.classId, profile.level).ok) return item;
        }
        const fallback = createEquipment(rng, Math.max(1, profile.level), rarity, 'ring0');
        return canEquip(fallback, profile.classId, profile.level).ok ? fallback : null;
    }

    announceOpeningDrop(item, x, y) {
        if (!item) return;
        this.toast(`首件蓝装：${item.name} · 可立即装备`, 'rare', true);
        this.effect('pillar', x, y, itemRarityColor(item), 1.2, 44);
        this.sfx?.play('rare');
    }

    dropLoot(run, m) {
        if (this.tutorial.dropRewards(run, m)) return;
        const depth = run.depth;
        const rng = run.rng;
        const cfg = TUNING.loot;
        const tier = m.isBoss ? 'boss' : m.isElite ? 'elite' : m.isChampion ? 'champion' : 'normal';
        const jitter = Math.max(0, cfg.ilvlJitter);
        const ilvl = clamp(
            depth * cfg.ilvlDepthFactor + (m.isBoss ? cfg.bossIlvlBonus : 0) + rng.int(-jitter, jitter),
            1,
            99,
        );
        const mf = run.stats.magicFind || 0;
        const profile = this.world.profile;
        const milestones = this.openingMilestones();
        // 首次远征第 1 层的第一个精英：保底一件当前角色可立即装备的蓝装。
        if (milestones && milestones.firstMagicDrop !== true && depth === 1 && m.isElite) {
            const item = this.rollOpeningEquip(run, 'magic', 'elite', ilvl);
            if (item) {
                milestones.firstMagicDrop = true;
                const ground = this.dropGroundItem(run, item, m.x, m.y);
                diagnostics?.item(tier, depth, item, 'first_magic');
                run.openingFirstMagic = {
                    name: item.name, rarity: item.rarity, itemId: item.id, groundId: ground?.id || '',
                };
                this.announceOpeningDrop(item, m.x, m.y);
                this.queueSave();
                this.emitTest('opening.firstMagic', { name: item.name, rarity: item.rarity, depth });
            }
        }

        const goldMin = Math.min(cfg.goldRandomMin, cfg.goldRandomMax);
        const goldMax = Math.max(cfg.goldRandomMin, cfg.goldRandomMax);
        const goldBase = m.gold * rng.range(goldMin, goldMax)
            * (1 + depth * cfg.goldDepthBonus)
            * (1 + (run.stats.goldFind || 0) / 100);
        const gold = Math.max(1, Math.round(goldBase));
        this.world.profile.gold += gold;
        diagnostics?.gold('kill', profile.gold, gold);
        run.goldEarned += gold;
        this.addFloating(m.x, m.y - 10, `+${gold} 金币`, '#f2d45c', 0.8, false, { category: 'gold' });
        this.queueSave();

        let itemCount = dropItemCount(m, cfg, (p) => rng.chance(p));
        // 丰饶只影响装备/材料数量，不碰任务物品保底。
        const qtyBonus = blessingQuery(run.blessings, 'loot.quantity', { depth });
        if (qtyBonus > 0 && itemCount > 0) {
            const bonus = itemCount * qtyBonus / 100;
            itemCount += Math.floor(bonus);
            if (rng.chance(bonus - Math.floor(bonus))) itemCount += 1;
        }

        for (let i = 0; i < itemCount; i++) {
            const importTier = m.isBoss && i === 0 ? 'boss' : tier;
            // 精英/Boss 常规掉落走稀有保底，不再抽品阶权重轮盘；首杀专属奖励在下方独立结算。
            const forcedRarity = guaranteedDropRarity(m, i, cfg);
            const item = forcedRarity
                ? rollDropItem(rng, { ilvl, rarity: forcedRarity, mf, tier: importTier })
                : rollDropItem(rng, { ilvl, mf, tier: importTier, dropDepth: depth });
            this.dropGroundItem(run, item, m.x, m.y);
            diagnostics?.item(tier, depth, item, 'equipment', forcedRarity === 'rare');
        }

        // 首次击败守门者：额外保底一件稀有装备，并由 bossDeath 播放一次性演出。
        if (milestones && milestones.firstGuardian !== true && m.isBoss) {
            const item = this.rollOpeningEquip(run, 'rare', 'boss', ilvl);
            if (item) {
                milestones.firstGuardian = true;
                const ground = this.dropGroundItem(run, item, m.x, m.y);
                diagnostics?.item(tier, depth, item, 'first_guardian', true);
                run.openingGuardian = {
                    name: item.name, rarity: item.rarity, itemId: item.id, groundId: ground?.id || '',
                };
                this.announceItem(item, m.x, m.y);
                this.queueSave();
                this.emitTest('opening.firstGuardian', { name: item.name, rarity: item.rarity, depth });
            }
        }

        // 守门者专属暗金：按 Boss 类型记录，首次击败必掉一次，重复挑战有低概率再掉。
        const exclusive = m.isBoss ? bossSpecialDropForKey(m.key) : null;
        if (exclusive && profile) {
            const claimed = Array.isArray(profile.bossExclusiveKeys) ? profile.bossExclusiveKeys : [];
            const first = !claimed.includes(m.key);
            if (first || rng.chance(0.2)) {
                const item = createUniqueItem(rng, exclusive, Math.max(ilvl, exclusive.ilvl));
                item.sourceBoss = m.key;
                item.bossExclusive = true;
                const ground = this.dropGroundItem(run, item, m.x, m.y);
                diagnostics?.item(tier, depth, item, first ? 'first_exclusive' : 'repeat_exclusive');
                if (first) {
                    profile.bossExclusiveKeys = claimed.concat(m.key).slice(-16);
                    this.queueSave();
                }
                run.bossExclusive = {
                    bossKey: m.key, name: item.name, first, groundId: ground?.id || '',
                };
                this.emitTest('game.bossExclusive', {
                    bossKey: m.key, name: item.name, first, rarity: item.rarity,
                });
            }
        }

        const runeChance = m.isBoss ? cfg.runeBossChance
            : m.isElite ? cfg.runeEliteChance
                : m.isChampion ? cfg.runeChampionChance : cfg.runeNormalChance;
        if (rng.chance(runeChance)) {
            const item = rollRune(rng, depth);
            this.dropGroundItem(run, item, m.x, m.y);
            diagnostics?.item(tier, depth, item, 'rune');
        }
        const gemChance = m.isBoss ? cfg.gemBossChance
            : m.isElite ? cfg.gemEliteChance
                : m.isChampion ? cfg.gemChampionChance : cfg.gemNormalChance;
        if (rng.chance(gemChance)) {
            const item = rollGem(rng, depth);
            this.dropGroundItem(run, item, m.x, m.y);
            diagnostics?.item(tier, depth, item, 'gem');
        }

        const potionChance = m.isBoss ? cfg.potionBossChance
            : m.isElite ? cfg.potionEliteChance
                : m.isChampion ? cfg.potionChampionChance : cfg.potionNormalChance;
        diagnostics?.count(tier, depth,
            m.isBoss || m.isElite ? null : m.isChampion ? cfg.championDropChance : cfg.normalDropChance,
            itemCount, qtyBonus, runeChance, gemChance, potionChance);
        if (rng.chance(potionChance)) {
            const kind = rng.chance(cfg.potionHpChance) ? 'hp' : 'mp';
            this.addPotion(kind, 1);
            diagnostics?.item(tier, depth, { materialKey: `potion:${kind}`, rarity: 'normal' }, 'potion');
            this.addFloating(m.x + 10, m.y - 24, kind === 'hp' ? '+治疗药水' : '+法力药水', kind === 'hp' ? '#ff6b6b' : '#6b9bff', 0.8, false, { category: 'healResource' });
        }
        this.dropWorldstoneShard(run, m, tier);
        // SID09 保底：被标记的真实怪物死亡时额外掉一枚任务符文，仍须玩家拾取。
        if (m.questGuaranteedRune && !m.questRuneDropped) {
            m.questRuneDropped = true;
            this.dropQuestRune(run, m.x, m.y, 'SID09', tier);
        }
        this.refreshUI();
    }

    /** 事件金币统一入口：与击杀掉落共用金币字段与飘字表现。 */
    grantEventGold(run, amount, x, y) {
        const profile = this.world.profile;
        const gold = Math.max(0, Math.round(Number(amount) || 0));
        if (!profile || !gold) return 0;
        profile.gold += gold;
        diagnostics?.gold('event_reward', profile.gold, gold);
        if (run) run.goldEarned = (run.goldEarned || 0) + gold;
        this.addFloating(x ?? run?.player?.x ?? 0, (y ?? run?.player?.y ?? 0) - 18, `+${gold} 金币`, '#f2d45c', 0.9, false, { category: 'gold' });
        this.sfx?.play('coin');
        this.queueSave();
        return gold;
    }

    dropGroundItem(run, item, x, y) {
        if (!item) return;
        const angle = Math.random() * Math.PI * 2;
        const radius = 12 + Math.random() * 42;
        const gx = x + Math.cos(angle) * radius;
        const gy = y + Math.sin(angle) * radius;
        const pos = isWalkable(run.map, gx, gy, 8) ? { x: gx, y: gy } : { x, y };
        const ground = {
            id: uid('g'),
            item,
            x: pos.x,
            y: pos.y,
            born: 0,
            color: itemRarityColor(item),
        };
        run.groundItems.push(ground);
        this.announceItem(item, pos.x, pos.y);
        return ground;
    }

    dropWorldstoneShard(run, m, tier = m.isBoss ? 'boss' : m.isElite ? 'elite' : m.isChampion ? 'champion' : 'normal') {
        const profile = this.world.profile;
        const dryBefore = profile?.worldstone?.dryKills || 0;
        const result = rollWorldstoneShard(profile, m, run?.depth, run?.rng);
        diagnostics?.shard(tier, run?.depth, result, worldstoneDropChance(run?.depth),
            TUNING.worldstone.dropPityKills, dryBefore, profile?.worldstone?.dryKills || 0);
        if (!result.drop) return;
        const item = stackItemFromMaterialKey(WORLDSTONE_KEY, 1);
        if (!item) return;
        item.id = uid('ws');
        this.dropGroundItem(run, item, m.x, m.y);
        diagnostics?.item(tier, run.depth, item, 'worldstone');
    }

    announceItem(item, x, y) {
        if (!item) return;
        const color = itemRarityColor(item);
        if (item.kind === 'shard') {
            this.toast('掉落：世界之石碎片', 'legend', true);
            this.effect('pillar', x || this.world.run?.player?.x, y || this.world.run?.player?.y, color, 1.2, 40);
            this.sfx?.play('rune');
            return;
        }
        if (isValuableItem(item)) {
            const label = item.rarity === 'set'
                ? '套装'
                : item.rarity === 'unique'
                    ? (item.bossExclusive ? '守门者专属' : '暗金')
                    : item.kind === 'rune'
                        ? '高阶符文'
                        : item.kind === 'gem'
                            ? '高阶宝石'
                            : '贵重掉落';
            this.toast(`掉落：${item.name}（${label}）`, item.kind === 'rune' ? 'rune' : 'legend', true);
            this.effect('pillar', x || this.world.run.player.x, y || this.world.run.player.y, color, 1.2, 40);
            this.sfx?.play('legend');
        } else if (item.rarity === 'rare') {
            // 普通稀有掉落保留声音和轻提示，不再弹出遮挡画面的卡片。
            this.toast(`掉落：${item.name}`, 'rare');
            this.sfx?.play('rare');
        }
    }

    addPotion(kind, count) {
        const profile = this.world.profile;
        if (!profile) return false;
        const key = kind === 'mp' ? 'mp' : 'hp';
        profile.potions[key] = Math.min(TUNING.economy.maxPotions, (profile.potions[key] || 0) + count);
        this.queueSave();
        return true;
    }

    nearestGroundItem(run, maxDist = 70) {
        const p = run.player;
        const pickupBonus = 1 + blessingQuery(run.blessings, 'loot.pickupRange', { depth: run.depth }) / 100;
        let best = null;
        let bestD = maxDist * pickupBonus;
        for (const g of run.groundItems) {
            const d = Math.hypot(g.x - p.x, g.y - p.y);
            if (d < bestD) {
                bestD = d;
                best = g;
            }
        }
        return best;
    }

    pickup(itemId) {
        const run = this.world.run;
        if (!run) return;
        let g = itemId ? run.groundItems.find((x) => x.id === itemId || x.item.id === itemId) : null;
        if (!g) g = this.nearestGroundItem(run, 80);
        if (!g) {
            this.toast('附近没有可拾取的物品', 'warn');
            return;
        }
        const pickupRange = 110 * (1 + blessingQuery(run.blessings, 'loot.pickupRange', { depth: run.depth }) / 100);
        if (Math.hypot(g.x - run.player.x, g.y - run.player.y) > pickupRange) {
            this.toast('距离太远，走近一些', 'warn');
            return;
        }
        const result = addToInventory(this.world.profile, g.item);
        if (!result.ok) {
            this.toast(result.reason || '背包已满', 'warn');
            this.sfx?.play('error');
            return;
        }
        run.groundItems = run.groundItems.filter((x) => x !== g);
        this.world.profile.itemsFound++;
        this.world.run.itemsFound++;
        if (result.emberLeveled) this.announceEmberLevel(result.emberLevel, 'codex');
        if (result.codexNew) this.bumpWeeklyGoal('codex');
        trackBestItem(this.world.profile, g.item);
        if (g.item.rarity === 'unique' || g.item.rarity === 'set') {
            if (!Array.isArray(run.runDrops)) run.runDrops = [];
            if (!run.runDrops.some((x) => x.id === g.item.id)) {
                run.runDrops.push({ id: g.item.id, name: g.item.name, rarity: g.item.rarity });
                if (run.runDrops.length > 12) run.runDrops.shift();
            }
        }
        this.toast(`拾取：${g.item.name}`, isValuableItem(g.item) ? 'legend' : 'good', isValuableItem(g.item));
        this.sfx?.play(g.item.kind === 'rune' || g.item.kind === 'gem' || g.item.kind === 'shard' ? 'rune' : 'pickup');
        this.queueSave();
        this.refreshUI();
        const tutorialItem = this.isTutorialItem(g.item);
        this.emitQuestFact('item.picked', {
            itemId: g.item.id,
            kind: g.item.kind || '',
            rarity: g.item.rarity || '',
            materialKey: materialKey(g.item) || '',
            questSource: g.questSource || '',
            origin: tutorialItem ? 'tutorial' : 'loot',
            tutorial: tutorialItem,
        }, tutorialItem ? 'tutorial' : 'combat');
        this.emitTest('game:loot', { name: g.item.name, rarity: g.item.rarity, kind: g.item.kind });
        markTutorialReceived(this.world.profile, g.item);
        this.tutorial.pickedUp(g.item);
        // 教学领取记录与材料数量在同一份角色快照内落盘。
        if (this.world.profile.tutorial?.earned) this.flushSave(true);
    }

    pickupNearest() {
        this.pickup(null);
    }

    /** 唯一的交互前态检查；通过返回空字符串，失败返回拒绝原因。 */
    interactGuard(source) {
        if (!QUEST_INTERACT_SOURCES.includes(source)) return 'invalid_source';
        const w = this.world;
        if (isLoadingBlocking()) return 'loading';
        if (typeof window !== 'undefined' && window.innerHeight > window.innerWidth + 8) return 'portrait';
        if (typeof document !== 'undefined' && document.hidden) return 'hidden';
        // 面板会同时把状态切到 paused；先归因为 panel_open，便于 UI/诊断区分。
        if (w.ui.openPanel) return 'panel_open';
        if (!this.state?.is('playing') || w.screen !== 'playing') return 'not_playing';
        if (this.activityContext() !== 'dungeon') return 'wrong_area';
        const run = w.run;
        if (!run || run.quests?.ended) return 'no_run';
        if (!run.player || run.player.dead || run.player.hp <= 0) return 'dead';
        return '';
    }

    interactFailText(reason = '') {
        const reasons = {
            invalid_source: '当前交互方式不可用',
            loading: '加载中，请稍候',
            portrait: '请横屏操作',
            hidden: '游戏在后台，回到前台后再交互',
            panel_open: '先关闭已打开的面板',
            not_playing: '当前状态不能交互',
            wrong_area: '当前区域不能交互',
            no_run: '当前没有可交互的本层目标',
            dead: '角色已倒下，无法交互',
            not_found: '交互目标已失效',
            too_far: '距离太远，走近一些',
            blocked_los: '视线被挡住，换个位置',
            unavailable: '这个目标当前不可交互',
            channeling: '正在交互，请稍候',
            already_done: '已经处理过了',
            cooldown: '交互冷却中，请稍候',
            not_event: '这不是可结算的事件',
            no_profile: '角色档案未载入',
            gold: '金币不足',
            no_camp: '营地尚未载入',
            blocked: '当前状态不能操作营地',
        };
        return reasons[reason] || '当前无法交互';
    }

    interactLabel(target) {
        if (!target) return '物体';
        if (target.kind === 'random_event') {
            const event = this.world?.run?.event;
            if (target.state === 'done' || target.available === false) return event ? `已平息的${event.name}` : '已平息的事件';
            if (event?.id === 'choice_room') {
                return String(target.stepKey || '').endsWith(':ambition') ? '野心之选（赌装备）' : '贪婪之选（赌金币）';
            }
            return event?.name || '未知事件';
        }
        if (target.kind === 'blessing_shrine') {
            return target.state === 'done' ? '已沉寂的祝福神殿' : '祝福神殿';
        }
        if (target.kind === 'echo_stone') return '回响刻石';
        if (target.kind === 'brazier') return target.state === 'done' ? '已点亮的引路火盆' : '引路火盆';
        if (target.kind === 'corrupted_root') return target.state === 'done' ? '已摧毁的腐化根须' : '腐化根须';
        if (target.kind === 'soul_lantern') return target.state === 'done' ? '已点亮的魂灯' : '魂灯';
        if (target.kind === 'side_brazier') return '支线火盆';
        if (target.kind === 'lost_altar') return '失落祭坛';
        if (target.kind === 'hidden_chest') return '隐秘货箱';
        if (target.kind === 'cursed_chest') return target.state === 'done' ? '已开启的诅咒宝箱' : '诅咒宝箱';
        if (target.kind === 'corrupted_totem') return target.state === 'done' ? '已摧毁的腐化图腾' : '腐化图腾';
        if (target.kind === 'ritual_altar') return target.state === 'done' ? '已摧毁的仪式祭坛' : '仪式祭坛';
        if (target.kind === 'caravan_crate') return target.state === 'done' ? '已找回的商队货物' : '商队货物';
        if (target.kind === 'seal_anchor') return target.state === 'done' ? '已安放烬印的锚点' : '烬印锚点';
        if (target.kind === 'rift_spire') return target.state === 'done' ? '已关闭的裂隙尖塔' : '裂隙尖塔';
        if (target.kind === 'echo_fragment') {
            const run = this.world?.run;
            const chapter = run ? chapterForDepth(run.depth) : null;
            return chapter && isChapterEndDepth(run.depth) ? chapter.ritual.finalLabel : '本层回响残片';
        }
        return '交互物';
    }

    /** 候选顺序：主线30 → 支线20 → 传送门10 → 地面物5；同优先级按距离、再按 uid。 */
    interactCandidates(run = this.world.run) {
        if (!run || !run.player) return [];
        const p = run.player;
        const list = objectInteractCandidates(run, p, {
            radius: QUEST_INTERACT.radius,
            canSee: (target) => hasLineOfSight(run.map, p.x, p.y, target.x, target.y),
        });
        // 覆盖层必须已提交通关才出现传送门候选；legacy 层保持 exitActive 旧行为。
        const portalReady = run.exitActive && (run.quests?.mode !== QUEST_MODE.FULL || run.cleared === true);
        if (portalReady) {
            const distance = Math.hypot(p.x - run.map.exit.x, p.y - run.map.exit.y);
            if (distance <= QUEST_INTERACT.radius) {
                list.push({ type: 'portal', priority: QUEST_INTERACT.priority.portal, distance, key: 'portal' });
            }
        }
        const ground = this.nearestGroundItem(run, 90);
        if (ground) {
            list.push({
                type: 'ground',
                priority: QUEST_INTERACT.priority.ground,
                distance: Math.hypot(ground.x - p.x, ground.y - p.y),
                key: `ground:${ground.id}`,
                ground,
            });
        }
        return rankInteractCandidates(list);
    }

    /**
     * 交互单入口：来源→运行/可见→面板→区域→存活→对象/可用→距离→视线→防重/引导。
     * 成功只改对象状态并发出恰好一条 interact.committed 事实；拾取与传送门走原业务。
     */
    requestInteract(source = 'keyboard', targetUid = null) {
        const blocked = this.interactGuard(source);
        if (blocked) {
            if (this.world.area === 'dungeon' && !['panel_open', 'loading'].includes(blocked)) {
                this.toast(this.interactFailText(blocked), 'info');
            }
            return { ok: false, reason: blocked, source: String(source || '') };
        }
        const run = this.world.run;
        if (!targetUid) {
            const candidate = this.interactCandidates(run)[0];
            if (!candidate) {
                this.toast('附近没有可交互的东西', 'info');
                return { ok: false, reason: 'no_target', source };
            }
            if (candidate.type === 'object') return this.requestInteract(source, candidate.target.uid);
            if (candidate.type === 'portal') {
                return this.requestDescend(source);
            }
            this.pickup(candidate.ground.id);
            return { ok: true, reason: '', source, targetUid: candidate.ground.id, kind: 'ground', role: 'ground' };
        }
        const target = (run.interactables || []).find((entry) => entry.uid === targetUid);
        if (!target) return { ok: false, reason: 'not_found', source, targetUid };
        if (target.state !== 'idle' || !target.available) {
            return { ok: false, reason: 'unavailable', source, targetUid };
        }
        const distance = Math.hypot(target.x - run.player.x, target.y - run.player.y);
        if (distance > QUEST_INTERACT.radius + target.radius) {
            this.toast('距离太远，走近一些', 'warn');
            return { ok: false, reason: 'too_far', source, targetUid, distance: Math.round(distance) };
        }
        if (!target.ignoreLos && !hasLineOfSight(run.map, run.player.x, run.player.y, target.x, target.y)) {
            this.toast('视线被挡住，换个位置', 'warn');
            return { ok: false, reason: 'blocked_los', source, targetUid, distance: Math.round(distance) };
        }
        // 随机事件只结算本层事件状态，不推进任务事实或掉落表。
        if (target.kind === 'random_event') {
            return {
                ...resolveEvent(this, run, target),
                source,
                targetUid: target.uid,
                kind: target.kind,
                role: target.role,
            };
        }
        // 祝福神殿不推进任何任务事实；由世界直接打开祝福选择。
        if (target.kind === 'blessing_shrine' || target.shrineKind) {
            const opened = this.openBlessingDraft({
                source: 'shrine', depth: run.depth, shrineUid: target.uid,
            });
            if (opened.ok) {
                this.emitTest('blessing.shrine.opened', { shrineUid: target.uid, depth: run.depth });
            }
            return {
                ok: opened.ok === true,
                reason: opened.reason || '',
                source,
                targetUid: target.uid,
                kind: target.kind,
                role: target.role,
            };
        }
        const result = this.quests.commitInteract(run, targetUid, run.clockMs, {
            cooldownMs: QUEST_INTERACT.cooldownMs,
        });
        if (!result.ok) {
            if (['cooldown', 'channeling', 'already_done'].includes(result.reason)) {
                return { ...result, source };
            }
            this.toast(this.interactFailText(result.reason), 'warn');
            return { ...result, source };
        }
        if (result.channeling) return { ...result, source };
        if (result.kind === QUEST_MAIN_D1.brazierKind) {
            this.effect('pillar', target.x, target.y, '#ffb45c', 0.75, 30);
        } else if (result.kind === 'seal_anchor') {
            this.effect('pillar', target.x, target.y, '#ffd27a', 0.9, 36);
        } else if (result.kind === 'rift_spire') {
            this.effect('pillar', target.x, target.y, '#7ff4e0', 0.95, 38);
        } else if (result.kind === QUEST_MAIN_D1.fragmentKind) {
            this.effect('pillar', target.x, target.y, '#83c7bb', 1.2, 48);
        }
        const fact = this.emitQuestFact('interact.committed', {
            targetUid: result.targetUid,
            kind: result.kind,
            role: result.role,
            stepKey: result.stepKey,
            source,
        }, 'environment');
        // 任务对象命中后由世界执行一次有界副作用（SID10/SID12 刷怪），不改任务进度第二份。
        this.onSideInteracted(run, result.targetUid);
        return { ...result, source, fact };
    }

    /** 引导完成时由这里统一发事实；移动/受击/面板中断在 controller 内归零。 */
    updateInteractChannels(run = this.world.run) {
        if (!run || !run.quests) return;
        const committed = this.quests.tickChannels(run, {
            blocked: !!this.world.ui.openPanel || !run.player || run.player.dead || run.player.hp <= 0,
        });
        for (const entry of committed) {
            this.emitQuestFact('interact.committed', {
                targetUid: entry.targetUid,
                kind: entry.kind,
                role: entry.role,
                stepKey: entry.stepKey,
                source: 'channel',
            }, 'environment');
            this.onSideInteracted(run, entry.targetUid);
        }
    }

    /** 保留旧调用名，全部转交单入口。 */
    interact() {
        return this.requestInteract('keyboard');
    }

    tapWorld(x, y) {
        if (this.world.area === 'camp') return this.campTapWorld(x, y);
        const run = this.world.run;
        if (!run) return { ok: false, reason: 'no_run' };
        if (!this.canCombatAct(run)) return { ok: false, reason: 'blocked' };
        // 世界点击先命中具体交互对象，再回落到原地面物/传送门点击。
        let best = null;
        let bestD = Infinity;
        for (const target of run.interactables || []) {
            if (!target.available || target.state !== 'idle') continue;
            const d = Math.hypot(target.x - x, target.y - y);
            const hit = Math.max(40, target.radius + 28);
            if (d <= hit && d < bestD) {
                bestD = d;
                best = target;
            }
        }
        if (best) return this.requestInteract('worldClick', best.uid);
        let item = null;
        let itemD = 70;
        for (const g of run.groundItems) {
            const d = Math.hypot(g.x - x, g.y - y);
            if (d < itemD) {
                itemD = d;
                item = g;
            }
        }
        if (item) {
            this.pickup(item.id);
            return { ok: true, reason: '', source: 'worldClick', targetUid: item.id, kind: 'ground', role: 'ground' };
        }
        if (run.exitActive && (run.quests?.mode !== QUEST_MODE.FULL || run.cleared === true)
            && Math.hypot(run.map.exit.x - x, run.map.exit.y - y) < 90) {
            const result = this.requestDescend('worldClick');
            return { ...result, source: 'worldClick', targetUid: 'portal', kind: 'portal', role: 'portal' };
        }
        return { ok: false, reason: 'no_target', source: 'worldClick' };
    }

    /**
     * 下一层唯一入口：覆盖层必须已提交通关（exitActive && cleared），
     * 并在传送门交互距离内；legacy 层保持旧行为。不能靠营地选层绕过。
     */
    requestDescend(source = 'keyboard') {
        const blocked = this.interactGuard(source);
        if (blocked) return { ok: false, reason: blocked, source };
        const run = this.world.run;
        if (!run || !this.world.profile) return { ok: false, reason: 'no_run', source };
        if (run.exitActive !== true) return { ok: false, reason: 'exit_locked', source };
        if (run.quests?.mode === QUEST_MODE.FULL && run.cleared !== true) {
            return { ok: false, reason: 'floor_not_cleared', source };
        }
        const distance = Math.hypot(run.player.x - run.map.exit.x, run.player.y - run.map.exit.y);
        if (distance > QUEST_INTERACT.radius) {
            return { ok: false, reason: 'too_far', source, distance: Math.round(distance) };
        }
        const depth = run.depth;
        const result = this.descend();
        return { ...result, source, from: depth };
    }

    descend() {
        const w = this.world;
        const run = w.run;
        if (!run || !w.profile) return { ok: false, reason: 'no_run' };
        if (run.exitActive !== true) return { ok: false, reason: 'exit_locked' };
        if (run.quests?.mode === QUEST_MODE.FULL && run.cleared !== true) {
            return { ok: false, reason: 'floor_not_cleared' };
        }
        const next = Math.min(TUNING.monster.maxDepth, run.depth + 1);
        // 覆盖层的解锁已在 commitFloorClear 完成；legacy 层沿用旧路径。
        if (run.quests?.mode !== QUEST_MODE.FULL) {
            w.profile.maxDepth = Math.max(w.profile.maxDepth, next);
            rememberWorldstoneDepth(w.profile);
            // legacy 层没有 commitFloorClear；在真实下楼前按本层结果提交一次。
            const legacyBlessings = this.recordRunBestBlessings(w.profile, run, run.depth);
            if (!this.demoActive && run.challengeClearSubmitted !== true) {
                run.challengeClearSubmitted = true;
                this.queueChallengeSubmission({
                    deepest: challengeDeepest(w.profile),
                    clearMs: Math.round(run.clockMs || 0),
                    clearDepth: run.depth,
                    blessingCount: legacyBlessings,
                    depth: run.depth,
                    classId: w.profile.classId,
                }, 'legacy-descend');
            }
        }
        w.profile.selectedDepth = Math.min(w.profile.maxDepth, next);
        this.queueSave();
        // 祝福实例、等级、计时器跨层保留；生命/法力按比例携带。
        this.startRun(w.profile, next, {
            continuous: true,
            carry: {
                blessings: run.blessings || null,
                hpRatio: run.player.hp / Math.max(1, run.stats.maxLife),
                manaRatio: run.player.mana / Math.max(1, run.stats.maxMana),
                paladinBlessingDepth: run.paladinBlessingDepth,
            },
        });
        this.state.setState('playing');
        this.toast(`深入第 ${next} 层。`, 'good');
        this.emitTest('game:floor', { depth: next });
        return { ok: true, reason: '', depth: next };
    }

    bossDeath(run, m) {
        run.bossKilled = true;
        const echoBoss = m.key === 'echo_shadow';
        this.effect('bossDeath', m.x, m.y, echoBoss ? '#83c7bb' : '#f2d45c', echoBoss ? 1.9 : 1.6, echoBoss ? 170 : 140);
        // 终章专属回响：Boss 死亡时再扩散一圈冷色回声。
        if (echoBoss) this.effect('nova', m.x, m.y, '#83c7bb', 1.4, 240);
        this.world.view.shake = echoBoss ? 14 : 12;
        this.sfx?.play('boss');
        this.emitQuestFact('boss.killed', {
            bossId: m.id,
            bossKey: m.key || '',
            depth: run.depth,
        }, 'combat');
        this.grantEmberXp(40, 'boss');
        this.bumpWeeklyGoal('bosses');
        // 首次守门者：一次性演出与文案，不新增第二条结算路径。
        const firstGuardian = run.openingGuardian && !run.openingGuardianShown;
        if (firstGuardian) {
            run.openingGuardianShown = true;
            this.effect('pillar', m.x, m.y, '#f2d45c', 1.6, 64);
            this.effect('nova', m.x, m.y, '#ffd27a', 1.1, 220);
            this.world.view.shake = Math.max(this.world.view.shake, 16);
            this.sfx?.play('legend');
            this.emitTest('opening.firstGuardianShown', { name: run.openingGuardian.name, depth: run.depth });
        }
        const firstGuardianText = firstGuardian ? `首次守门者保底：${run.openingGuardian.name}已掉落。` : '';
        // 覆盖层：Boss 死亡只推进主线步骤，不直接开门/解锁；最终交互提交通关。
        if (run.quests?.mode === QUEST_MODE.FULL) {
            const floor = this.questPanelSnapshot();
            const main = floor.main;
            const ritualDone = main?.steps?.[0]?.done === true;
            const ritual = ritualForDepth(run.depth);
            const ritualLabel = ritual?.label || '点亮引路火盆';
            const finalLabel = ritual && isChapterEndDepth(run.depth)
                ? ritual.finalLabel
                : '取回本层回响残片';
            syncQuestObjects(run);
            this.toast(
                ritualDone
                    ? `击败 ${m.name}！${firstGuardianText}返回 Boss 房${finalLabel}。`
                    : `击败 ${m.name}！${firstGuardianText}还需${ritualLabel}，之后才能${finalLabel}。`,
                'legend',
                true,
            );
        } else {
            run.exitActive = true;
            const profile = this.world.profile;
            const nextDepth = Math.min(TUNING.monster.maxDepth, run.depth + 1);
            profile.maxDepth = Math.max(profile.maxDepth, nextDepth);
            profile.selectedDepth = Math.min(profile.maxDepth, nextDepth);
            rememberWorldstoneDepth(profile);
            this.queueSave();
            this.toast(`击败 ${m.name}！${firstGuardianText}传送门已开启，可深入第 ${run.depth + 1} 层。`, 'legend', true);
        }
        this.emitTest('game:bossDead', { name: m.name, depth: run.depth });
    }

    playerDeath(run) {
        const p = run.player;
        if (p.dead) return;
        p.dead = true;
        p.hp = 0;
        // 死亡结束本局，层间检查点不能用于复活或回档。
        this.clearActiveRunCheckpoint();
        const profile = this.world.profile;
        profile.deaths++;
        const loss = Math.floor(profile.gold * TUNING.economy.deathGoldLoss);
        profile.gold = Math.max(0, profile.gold - loss);
        diagnostics?.gold('death', profile.gold, -loss);
        this.world.view.damageFlash = 1;
        this.world.view.shake = 12;
        this.effect('death', p.x, p.y, '#8a1a1a', 1.2, 60);
        // 先快照本局构筑，再释放全部祝福；死亡页只读这份快照。
        const blessingSnap = run.blessings ? blessingSnapshot(run.blessings) : null;
        const newFound = run.blessingNewDiscoveries || 0;
        if (profile.blessingCodex && blessingSnap) {
            const best = profile.blessingCodex.bestRun || { depth: 0, blessings: 0, resonances: [] };
            if (blessingSnap.count > (best.blessings || 0)) {
                profile.blessingCodex.bestRun = {
                    depth: run.depth,
                    blessings: blessingSnap.count,
                    resonances: blessingSnap.resonances.map((r) => r.name),
                };
            }
        }
        // 死亡结束本局：只提交“单局祝福数”，不提交通关用时。
        const deathBlessings = blessingSnap?.count || 0;
        if (!this.demoActive && deathBlessings > 0) {
            this.queueChallengeSubmission({
                blessingCount: deathBlessings,
                depth: run.depth,
                classId: profile.classId,
            }, 'death');
        }
        const deathLoadout = [];
        for (const slot of Object.keys(profile.equipment || {})) {
            const eq = profile.equipment[slot];
            if (eq && eq.name) deathLoadout.push(eq.name);
        }
        const deathDrops = Array.isArray(run.runDrops)
            ? run.runDrops.map((x) => ({ name: x.name, rarity: x.rarity }))
            : [];
        this.world.screen = 'dead';
        this.world.ui.death = {
            depth: run.depth,
            kills: run.kills,
            goldEarned: run.goldEarned,
            itemsFound: run.itemsFound,
            damageDealt: Math.round(run.damageDealt),
            damageTaken: Math.round(run.damageTaken),
            goldLost: loss,
            klass: getClass(profile.classId).name,
            level: profile.level,
            bestItem: profile.bestItem,
            source: run.lastDamageSource,
            durationSec: Math.round(run.elapsed || 0),
            cause: {
                source: run.lastDamageSource || '',
                element: run.lastDamageElement || 'physical',
                action: run.lastDamageAction || '',
            },
            drops: deathDrops,
            loadout: deathLoadout,
            blessings: blessingSnap ? {
                count: blessingSnap.count,
                list: blessingSnap.list,
                resonances: blessingSnap.resonances,
            } : null,
            blessingNew: newFound,
            revive: this.reviveQuote(run, profile),
        };
        this.world.ui.openPanel = null;
        this.world.ui.blessingDraft = null;
        this.world.ui.blessingPanel = false;
        this.state.setState('gameOver');
        this.emitQuestFact('player.died', { depth: run.depth, source: run.lastDamageSource || '' }, 'combat');
        this.endRunQuests('death');
        // 死亡是唯一的中途回营方式：本局祝福全部消散。
        this.releaseRunBlessings(run, 'death');
        this.clearRunGuard(profile);
        this.emitTest('blessing.cleared', { reason: 'death', depth: run.depth, count: blessingSnap?.count || 0 });
        this.clearVoice();
        this.flushSave(true);
        this.sfx?.play('death');
        this.emitTest('game:death', this.world.ui.death);
        this.notify();
    }

    /* ------------------------------------------------------------------ */
    /* 营地：药水 / 商店 / 赌博 / 分解 / 方块 / 仓库                       */
    /* ------------------------------------------------------------------ */

    tryAutoHpPotion(run) {
        if (!this.canCombatAct(run)) return;
        const p = run.player;
        if (!(p.hp < run.stats.maxLife * TUNING.economy.autoHpThreshold)
            || (this.world.profile.potions.hp || 0) <= 0
            || this.time < p.potionCd) return;
        return this.usePotion('hp', true);
    }

    tryAutoMpPotion(run) {
        if (!this.canCombatAct(run)) return;
        const p = run.player;
        if (!(p.mana < run.stats.maxMana * TUNING.economy.autoMpThreshold)
            || (this.world.profile.potions.mp || 0) <= 0
            || this.time < p.potionCd) return;
        return this.usePotion('mp', true);
    }

    usePotion(kind, silent = false) {
        const w = this.world;
        const run = w.run;
        const profile = w.profile;
        if (!this.canCombatAct(run)) return { ok: false, reason: 'blocked' };
        const p = run.player;
        if (this.time < p.potionCd) {
            if (!silent) this.toast('红蓝药水共享冷却中，请稍后重试', 'warn');
            return { ok: false, reason: 'cooldown' };
        }
        const key = kind === 'mp' ? 'mp' : 'hp';
        if ((profile.potions[key] || 0) <= 0) {
            if (!silent) this.toast(key === 'hp' ? '没有治疗药水' : '没有法力药水', 'warn');
            return { ok: false, reason: 'empty' };
        }
        if (key === 'hp' && p.deathSave?.active) {
            if (!silent) this.toast('灰血期间只能靠吸血回血', 'warn');
            return { ok: false, reason: 'grayblood' };
        }
        if (key === 'hp' && p.hp >= run.stats.maxLife * 0.999) {
            if (!silent) this.toast('生命已满', 'info');
            return { ok: false, reason: 'full' };
        }
        if (key === 'mp' && p.mana >= run.stats.maxMana * 0.999) {
            if (!silent) this.toast('法力已满', 'info');
            return { ok: false, reason: 'full' };
        }
        profile.potions[key]--;
        p.potionCd = this.time + TUNING.economy.potionCooldownMs;
        // 药水恢复量走属性汇总链路（装备/祝福 statMods → deriveStats → stats.potionPower），
        // 单路加算，不再从祝福查询表重复取值；stats.potionPower 已在 player.js 钳制 -50~100。
        const potionPower = 1 + clamp(
            (run.stats?.potionPower || 0), -50, 100,
        ) / 100;
        if (key === 'hp') {
            const heal = Math.max(1, Math.round(run.stats.maxLife * TUNING.economy.hpPotionRatio * potionPower));
            p.hp = Math.min(run.stats.maxLife, p.hp + heal);
            this.addFloating(p.x, p.y - 26, `+${heal}`, '#66e07a', 0.7, false, { category: 'healResource' });
            this.sfx?.play('potion');
        } else {
            const mana = Math.max(1, Math.round(run.stats.maxMana * TUNING.economy.mpPotionRatio * potionPower));
            p.mana = Math.min(run.stats.maxMana, p.mana + mana);
            this.addFloating(p.x, p.y - 26, `+${mana}`, '#6b9bff', 0.7, false, { category: 'healResource' });
            this.sfx?.play('potion');
        }
        this.queueSave();
        if (!silent) this.tutorial?.drankPotion?.(key);
        this.refreshUI();
        return { ok: true, reason: 'success' };
    }

    buyPotion(kind) {
        const profile = this.world.profile;
        if (!profile) return;
        const cost = TUNING.economy.buyPotionCost;
        if (profile.gold < cost) {
            this.toast('金币不足', 'warn');
            return;
        }
        const key = kind === 'mp' ? 'mp' : 'hp';
        if ((profile.potions[key] || 0) >= TUNING.economy.maxPotions) {
            this.toast('该药水已达上限', 'warn');
            return;
        }
        profile.gold -= cost;
        diagnostics?.gold('buy_potion', profile.gold, -cost);
        profile.potions[key]++;
        this.toast(`购买${key === 'hp' ? '治疗' : '法力'}药水（${cost} 金币）`, 'good');
        this.queueSave();
        this.refreshUI();
    }

    buyTownScroll() {
        const profile = this.world.profile;
        if (!profile) return;
        const cost = TUNING.economy.townPortalCost;
        if (profile.gold < cost) {
            this.toast('金币不足', 'warn');
            return;
        }
        if ((profile.townScrolls || 0) >= TUNING.economy.townPortalMax) {
            this.toast('回程卷轴已达上限', 'warn');
            return;
        }
        profile.gold -= cost;
        diagnostics?.gold('buy_scroll', profile.gold, -cost);
        profile.townScrolls = (profile.townScrolls || 0) + 1;
        this.toast(`购买回程卷轴（${cost} 金币）`, 'good');
        this.queueSave();
        this.refreshUI();
    }

    /**
     * 回程卷轴：保存当前远征检查点（层/祝福/生命与法力比例保留），
     * 结束挂起的本次 run 并返回营地；下次从检查点续接。Boss 房同样可用。
     * 卷轴为 0 张时不直接失败：弹确认框花紧急价格购买一张并立即使用；金币不足则不可用。
     */
    useTownScroll() {
        const w = this.world;
        const run = w.run;
        const profile = w.profile;
        if (!profile) return { ok: false, reason: 'no_profile' };
        if (!this.canCombatAct(run)) {
            this.toast('当前无法使用回程卷轴', 'warn');
            return { ok: false, reason: 'not_running' };
        }
        if ((profile.townScrolls || 0) <= 0) {
            const cost = TUNING.economy.townPortalEmergencyCost;
            if (profile.gold < cost) {
                this.toast(`金币不足，紧急购买回程卷轴需要 ${cost} 金币`, 'warn');
                return { ok: false, reason: 'poor' };
            }
            this.events.emit('ui:confirm', {
                title: '购买并使用回程卷轴？',
                message: `当前没有回程卷轴，消耗 ${cost} 金币购买一张并立即使用，保留当前远征进度返回灰烬营地（当前金币 ${profile.gold}）。`,
                confirmLabel: '购买并使用',
                onConfirm: () => this.confirmEmergencyTownScroll(),
            });
            return { ok: false, reason: 'needs_confirm' };
        }
        return this.executeTownScroll();
    }

    /** 确认战斗内紧急购买：扣紧急价格（卷轴即用即消，不进背包）后传送回营地。 */
    confirmEmergencyTownScroll() {
        const w = this.world;
        const run = w.run;
        const profile = w.profile;
        if (!profile) return { ok: false, reason: 'no_profile' };
        if (!this.canCombatAct(run)) {
            this.toast('当前无法使用回程卷轴', 'warn');
            return { ok: false, reason: 'not_running' };
        }
        const cost = TUNING.economy.townPortalEmergencyCost;
        if (profile.gold < cost) {
            this.toast('金币不足', 'warn');
            return { ok: false, reason: 'poor' };
        }
        profile.gold -= cost;
        diagnostics?.gold('buy_and_use_scroll', profile.gold, -cost);
        return this.executeTownScroll();
    }

    executeTownScroll() {
        const w = this.world;
        const run = w.run;
        const profile = w.profile;
        const saved = this.saveCurrentRunCheckpoint('portal');
        if (!saved.ok) this.toast('当前远征无法保存检查点，回程后本层将重新生成。', 'warn');
        if ((profile.townScrolls || 0) > 0) profile.townScrolls--;
        this.effect('portal', run.player.x, run.player.y, '#b68cff', 0.4, 30);
        this.sfx?.playFx?.('town_portal');
        // 收尾本次挂起 run；进度已由检查点落盘，续接走 resumeRunCheckpoint。
        this.endRunQuests('replace');
        this.releaseRunBlessings(run, 'replace');
        w.run = null;
        this.queueSave();
        this.toast('卷起回程卷轴，返回灰烬营地。', 'good', true);
        this.enterCamp('travel');
        this.refreshUI();
        return { ok: true };
    }

    buyShopItem(index) {
        const w = this.world;
        const profile = w.profile;
        if (!profile) return;
        const item = w.ui.shopStock[index];
        if (!item) return;
        if (profile.gold < item.price) {
            this.toast('金币不足', 'warn');
            return;
        }
        const result = addToInventory(profile, item);
        if (!result.ok) {
            this.toast(result.reason || '背包已满', 'warn');
            return;
        }
        profile.gold -= item.price;
        diagnostics?.gold('buy_item', profile.gold, -item.price);
        w.ui.shopStock[index] = null;
        this.toast(`购买：${item.name}`, 'good');
        this.queueSave();
        this.refreshUI();
    }

    /** 回响点唯一入口：按来源键幂等发放，不改变任何战斗属性。 */
    awardEchoSource(source, key, amount) {
        const profile = this.world.profile;
        if (!profile) return 0;
        const gained = awardEcho(profile, source, key, amount);
        if (!gained) return 0;
        this.queueSave();
        this.emitTest('echo.points', {
            source, key, gained, total: echoPoints(profile),
        });
        const labels = { guardian: '守门者首杀', weekly: '周常完成', challenge: '挑战层首通' };
        this.toast(`回响点 +${gained}（${labels[source] || '进度'}）`, 'good');
        return gained;
    }

    /** 营地回响手册兑换：点数兑换并立即装备外观，纯展示。 */
    buyEchoCosmetic(id) {
        const profile = this.world.profile;
        const item = cosmeticById(id);
        if (!profile || !item) return { ok: false, reason: 'unknown' };
        const echo = ensureEchoHandbook(profile);
        if (echo.owned.includes(item.id)) return this.equipEchoCosmetic(item.id);
        if (echo.points < item.cost) {
            this.toast(`需要 ${item.cost} 回响点，当前 ${echo.points}。`, 'warn');
            return { ok: false, reason: 'points', cost: item.cost, points: echo.points };
        }
        echo.points -= item.cost;
        echo.owned.push(item.id);
        echo.equipped[item.type] = item.id;
        this.queueSave();
        this.flushSave(true);
        this.sfx?.play('legend');
        this.toast(`兑换并装备：${item.name}（${item.cost} 回响点）`, 'legend', true);
        this.emitTest('echo.exchange', {
            id: item.id, type: item.type, cost: item.cost, points: echo.points, equipped: item.id,
        });
        this.refreshUI();
        return { ok: true, item, points: echo.points };
    }

    equipEchoCosmetic(id) {
        const profile = this.world.profile;
        const item = cosmeticById(id);
        if (!profile || !item) return { ok: false, reason: 'unknown' };
        const echo = ensureEchoHandbook(profile);
        if (!echo.owned.includes(item.id)) return { ok: false, reason: 'not_owned' };
        echo.equipped[item.type] = item.id;
        this.queueSave();
        this.sfx?.play('equip');
        this.toast(`已装备：${item.name}`, 'good');
        this.emitTest('echo.equip', { id: item.id, type: item.type });
        this.refreshUI();
        return { ok: true, item };
    }

    gamble() {
        const profile = this.world.profile;
        if (!profile) return;
        const cfg = TUNING.economy;
        const cost = cfg.gambleBaseCost + profile.level * cfg.gambleLevelCost;
        if (profile.gold < cost) {
            this.toast(`购买神秘装备需要 ${cost} 金币`, 'warn');
            return;
        }
        const rng = this.rng;
        const roll = rng.next();
        const uniqueMax = cfg.gambleUniqueChance;
        const setMax = uniqueMax + cfg.gambleSetChance;
        const rareMax = setMax + cfg.gambleRareChance;
        const rarity = roll < uniqueMax ? 'unique' : roll < setMax ? 'set' : roll < rareMax ? 'rare' : 'magic';
        const gambleMin = Math.min(cfg.gambleIlvlMin, cfg.gambleIlvlMax);
        const gambleMax = Math.max(cfg.gambleIlvlMin, cfg.gambleIlvlMax);
        const item = rollDropItem(rng, {
            ilvl: clamp(profile.level + rng.int(gambleMin, gambleMax), 1, cfg.gambleIlvlCap),
            rarity,
            mf: 0,
            tier: 'normal',
        });
        const result = addToInventory(profile, item);
        if (!result.ok) {
            this.toast('背包已满，无法购买神秘装备', 'warn');
            return;
        }
        profile.gold -= cost;
        diagnostics?.gold('buy_mystery_item', profile.gold, -cost);
        this.toast(`获得神秘装备：${item.name}`, item.rarity === 'unique' || item.rarity === 'set' ? 'legend' : 'good', item.rarity === 'unique' || item.rarity === 'set');
        this.sfx?.play(item.rarity === 'unique' || item.rarity === 'set' ? 'legend' : 'pickup');
        this.queueSave();
        this.refreshUI();
    }

    sell(itemId, source = 'inventory') {
        if (this.tutorial.protect(itemId)) { this.toast('教学材料请先完成练习，或跳过教学后再出售。', 'warn'); return; }
        const profile = this.world.profile;
        if (!profile) return;
        const list = source === 'stash' ? profile.stash : profile.inventory;
        const item = findItemById(list, itemId);
        if (!item) return;
        const price = sellPrice(item);
        removeItemById(list, itemId, item.stack || 1);
        profile.gold += price;
        diagnostics?.gold('sell', profile.gold, price);
        this.world.ui.cube = this.world.ui.cube.filter((id) => id !== itemId);
        this.toast(`出售 ${item.name}，获得 ${price} 金币`, 'good');
        this.sfx?.play('coin');
        this.updateCubeRecipe();
        this.queueSave();
        this.refreshUI();
    }

    sellJunk() {
        const profile = this.world.profile;
        if (!profile) return;
        const cfg = sanitizeSellSettings(profile.settings.sell);
        let total = 0;
        let count = 0;
        const keep = [];
        for (const item of profile.inventory) {
            const protectedItem = this.tutorial.protect(item.id) || item.runeword || hasWorldstoneInvestment(item);
            const junk = !protectedItem && matchesSellFilter(item, cfg, profile.classId);
            if (junk) {
                total += sellPrice(item);
                count++;
            } else {
                keep.push(item);
            }
        }
        if (!count) {
            this.toast('没有符合当前出售条件的装备', 'info');
            return;
        }
        profile.inventory = keep;
        profile.gold += total;
        diagnostics?.gold('sell_batch', profile.gold, total);
        this.world.ui.cube = this.world.ui.cube.filter((entry) => typeof entry === 'object' || profile.inventory.some((it) => it.id === entry));
        this.toast(`批量出售 ${count} 件，获得 ${total} 金币`, 'good');
        this.sfx?.play('coin');
        this.updateCubeRecipe();
        this.queueSave();
        this.refreshUI();
    }

    /** 按品级返回每件装备可熔出的塑造残骸数量。 */
    remainsPerRarity(rarity) {
        const e = TUNING.economy;
        switch (rarity) {
            case 'magic': return e.smeltRemainsMagic;
            case 'rare': return e.smeltRemainsRare;
            case 'set': return e.smeltRemainsSet;
            case 'unique': return e.smeltRemainsUnique;
            case 'normal':
            case 'superior':
            default: return e.smeltRemainsNormal;
        }
    }

    /**
     * 一键熔炼：与一键出售共用同一份出售筛选与受保护口径，
     * 命中的装备不换金币，而是按品级熔成「塑造残骸」。
     */
    smeltJunk() {
        const profile = this.world.profile;
        if (!profile) return;
        const cfg = sanitizeSellSettings(profile.settings.sell);
        let total = 0;
        let count = 0;
        const keep = [];
        for (const item of profile.inventory) {
            const protectedItem = this.tutorial.protect(item.id) || item.runeword || hasWorldstoneInvestment(item);
            const eligible = !protectedItem && matchesSellFilter(item, cfg, profile.classId);
            if (eligible) {
                total += this.remainsPerRarity(item.rarity);
                count++;
            } else {
                keep.push(item);
            }
        }
        if (!count) {
            this.toast('没有符合当前熔炼条件的装备', 'info');
            return;
        }
        profile.inventory = keep;
        profile.remains = Math.max(0, Math.round(profile.remains || 0)) + total;
        this.world.ui.cube = this.world.ui.cube.filter((entry) => typeof entry === 'object' || profile.inventory.some((it) => it.id === entry));
        this.toast(`熔炼 ${count} 件装备，获得 ${total} 塑造残骸`, 'good');
        this.sfx?.play('craft');
        this.updateCubeRecipe();
        this.queueSave();
        this.refreshUI();
    }

    /** 用塑造残骸兑换世界之石碎片：本地结算，不经过付费/广告链路。 */
    exchangeRemainsForShard() {
        const profile = this.world.profile;
        if (!profile) return;
        const cost = TUNING.economy.remainsPerShard;
        const remains = Math.max(0, Math.round(profile.remains || 0));
        if (remains < cost) {
            this.toast(`塑造残骸不足，需要 ${cost} 枚`, 'warn');
            return;
        }
        profile.remains = remains - cost;
        const item = stackItemFromMaterialKey(WORLDSTONE_KEY, 1);
        if (item) addStackMaterial(profile, item);
        this.toast(`兑换 1 枚世界之石碎片（-${cost} 塑造残骸）`, 'legend');
        this.sfx?.play('rune');
        this.updateCubeRecipe();
        this.queueSave();
        this.refreshUI();
    }

    /** 切换某个品级是否纳入一键出售；未知品级忽略。 */
    toggleSellRarity(groupId) {
        const profile = this.world.profile;
        if (!profile) return;
        const known = SELL_RARITY_GROUPS.some((g) => g.id === groupId);
        if (!known) return;
        const cfg = sanitizeSellSettings(profile.settings.sell);
        cfg.rarities[groupId] = !cfg.rarities[groupId];
        profile.settings.sell = cfg;
        this.queueSave();
        this.refreshUI();
    }

    /** 切换「仅出售职业不可用装备」开关。 */
    toggleSellClassOnly() {
        const profile = this.world.profile;
        if (!profile) return;
        const cfg = sanitizeSellSettings(profile.settings.sell);
        cfg.classOnly = !cfg.classOnly;
        profile.settings.sell = cfg;
        this.queueSave();
        this.toast(cfg.classOnly ? '仅出售当前职业无法使用的装备' : '职业限制已关闭，按品级筛选出售', 'info');
        this.refreshUI();
    }

    equip(itemId) {
        const profile = this.world.profile;
        if (!profile) return;
        const result = equipItem(profile, itemId);
        if (!result.ok) {
            this.toast(result.reason || '无法装备', 'warn');
            return;
        }
        if (this.world.area === 'dungeon' && this.world.run) this.refreshStats(this.world.run);
        this.toast(result.replaced ? '已更换装备' : '已装备', 'good');
        this.sfx?.play('equip');
        this.updateCubeRecipe();
        this.queueSave();
        this.refreshUI();
        this.emitTest('game:equip', { itemId, slot: result.slot });
        this.tutorial.equipped(itemId);
    }

    unequip(slot) {
        const profile = this.world.profile;
        if (!profile) return;
        const result = unequipSlot(profile, slot);
        if (!result.ok) {
            this.toast(result.reason || '无法卸下', 'warn');
            return;
        }
        if (this.world.area === 'dungeon' && this.world.run) this.refreshStats(this.world.run);
        this.sfx?.play('equip');
        this.queueSave();
        this.refreshUI();
    }

    equipBear(itemId) {
        const profile = this.world.profile;
        if (!profile) return;
        const result = equipToBear(profile, itemId);
        if (!result.ok) {
            this.toast(result.reason || '无法装备到巨熊', 'warn');
            return;
        }
        this.toast(result.replaced ? '已更换巨熊装备' : '已装备到巨熊', 'good');
        this.sfx?.play('equip');
        this.queueSave();
        this.refreshUI();
    }

    unequipBear(slot) {
        const profile = this.world.profile;
        if (!profile) return;
        const result = unequipBearSlot(profile, slot);
        if (!result.ok) {
            this.toast(result.reason || '无法卸下', 'warn');
            return;
        }
        this.toast('已从巨熊卸下', 'good');
        this.queueSave();
        this.refreshUI();
    }

    /* ------------------------------------------------------------------ */
    /* 词缀重铸：营地金币服务，保留底材与物等                             */
    /* ------------------------------------------------------------------ */

    rerollEligible(item) {
        return canRerollAffixes(item);
    }

    rerollCost(item) {
        return affixRerollCost(item);
    }

    findOwnedItem(itemId) {
        const profile = this.world.profile;
        if (!profile || !itemId) return null;
        const index = profile.inventory.findIndex((entry) => entry?.id === itemId);
        if (index >= 0) return { source: 'inventory', index, item: profile.inventory[index] };
        for (const slot of Object.keys(profile.equipment || {})) {
            const item = profile.equipment[slot];
            if (item && item.id === itemId) return { source: 'equipment', slot, item };
        }
        return null;
    }

    rerollItemAffixes(itemId) {
        const profile = this.world.profile;
        if (!profile) return { ok: false, reason: 'no_profile' };
        if (!this.inCampArea()) {
            this.toast('需要在营地找铁匠重铸词缀', 'warn');
            return { ok: false, reason: 'need_camp' };
        }
        const owned = this.findOwnedItem(itemId);
        if (!owned) {
            this.toast('找不到该装备', 'warn');
            return { ok: false, reason: 'not_found' };
        }
        const item = owned.item;
        if (!this.rerollEligible(item)) {
            this.toast('只有魔法或稀有装备可以重铸词缀', 'warn');
            return { ok: false, reason: 'ineligible' };
        }
        const cost = this.rerollCost(item);
        if (profile.gold < cost) {
            this.toast(`重铸需要 ${cost} 金币`, 'warn');
            return { ok: false, reason: 'gold', cost };
        }
        const next = createEquipment(this.rng, item.ilvl, item.rarity, item.baseKey);
        // 保留原 id：选中状态、装备栏引用与背包位置都不需要额外迁移。
        next.id = item.id;
        next.bossExclusive = item.bossExclusive === true;
        profile.gold -= cost;
        diagnostics?.gold('reroll_affixes', profile.gold, -cost);
        if (owned.source === 'inventory') profile.inventory[owned.index] = next;
        else profile.equipment[owned.slot] = next;
        if (this.world.area === 'dungeon' && this.world.run) this.refreshStats(this.world.run);
        this.queueSave();
        this.refreshUI();
        this.toast(`重铸完成：${next.name}（花费 ${cost} 金币）`, next.rarity === 'rare' ? 'legend' : 'good', next.rarity === 'rare');
        this.emitTest('game.itemRerolled', {
            itemId: next.id,
            cost,
            rarity: next.rarity,
            baseKey: next.baseKey,
        });
        return { ok: true, cost, item: next };
    }

    /* ------------------------------------------------------------------ */
    /* 装备耐久 / 修理                                                     */
    /* ------------------------------------------------------------------ */

    inCampArea() {
        const w = this.world;
        return !!(w.ui?.campAccess || w.screen === 'camp' || w.area === 'camp');
    }

    wearEquippedWeapon() {
        const profile = this.world.profile;
        if (!profile) return;
        if (!this.rng.chance(TUNING.item.durabilityWearChance)) return;
        const item = profile.equipment.weapon;
        if (!item) return;
        if (wearDurability(item, 1)) this.onEquipmentBroken(item);
        else this.queueSave();
    }

    wearEquippedArmor() {
        const profile = this.world.profile;
        if (!profile) return;
        if (!this.rng.chance(TUNING.item.durabilityWearChance)) return;
        const slots = ['armor', 'helm', 'shield', 'gloves', 'boots', 'belt'];
        const candidates = slots
            .map((slot) => profile.equipment[slot])
            .filter((item) => item && (Number(item.durability) || 0) > 0);
        if (!candidates.length) return;
        const item = this.rng.pick(candidates);
        if (wearDurability(item, 1)) this.onEquipmentBroken(item);
        else this.queueSave();
    }

    onEquipmentBroken(item) {
        if (this.world.area === 'dungeon' && this.world.run) this.refreshStats(this.world.run, true);
        this.toast(`${item.name} 已损坏，属性失效`, 'warn');
        this.sfx?.play('error');
        this.emitTest('game.equipmentBroken', { itemId: item.id, name: item.name });
        this.queueSave();
        this.refreshUI();
    }

    repairItem(itemId) {
        const profile = this.world.profile;
        if (!profile) return { ok: false, reason: '没有角色' };
        const item = findItemById(profile.inventory, itemId)
            || Object.keys(profile.equipment || {})
                .map((slot) => profile.equipment[slot])
                .find((entry) => entry && entry.id === itemId);
        if (!item) return { ok: false, reason: '找不到该装备' };
        const status = durabilityStatus(item);
        if (!status) return { ok: false, reason: '该物品没有耐久' };
        if (item.ethereal) {
            this.toast('无形装备无法修理', 'warn');
            this.sfx?.play('error');
            return { ok: false, reason: '无形装备无法修理' };
        }
        if (status.current >= status.max) {
            this.toast('装备无需修理', 'info');
            return { ok: false, reason: '无需修理' };
        }
        if (!this.inCampArea()) {
            this.toast('需要在营地找铁匠修理', 'warn');
            return { ok: false, reason: '需要在营地修理' };
        }
        const cost = repairCost(item);
        if (profile.gold < cost) {
            this.toast(`修理需要 ${cost} 金币`, 'warn');
            return { ok: false, reason: '金币不足' };
        }
        profile.gold -= cost;
        diagnostics?.gold('repair', profile.gold, -cost);
        repairItemDurability(item);
        if (this.world.area === 'dungeon' && this.world.run) this.refreshStats(this.world.run, true);
        this.toast(`修理 ${item.name}，花费 ${cost} 金币`, 'good');
        this.sfx?.play('equip');
        this.queueSave();
        this.refreshUI();
        this.emitTest('game.equipmentRepaired', { itemId: item.id, cost });
        return { ok: true, cost };
    }

    repairAllEquipment() {
        const profile = this.world.profile;
        if (!profile) return { ok: false, reason: '没有角色' };
        if (!this.inCampArea()) {
            this.toast('需要在营地找铁匠修理', 'warn');
            return { ok: false, reason: '需要在营地修理' };
        }
        const items = Object.keys(profile.equipment || {})
            .map((slot) => profile.equipment[slot])
            .filter((item) => item && canRepairItem(item));
        if (!items.length) {
            this.toast('没有需要修理的装备', 'info');
            return { ok: false, reason: '无需修理' };
        }
        const total = items.reduce((sum, item) => sum + repairCost(item), 0);
        if (profile.gold < total) {
            this.toast(`修理全部需要 ${total} 金币`, 'warn');
            return { ok: false, reason: '金币不足' };
        }
        profile.gold -= total;
        diagnostics?.gold('repair_all', profile.gold, -total);
        for (const item of items) repairItemDurability(item);
        if (this.world.area === 'dungeon' && this.world.run) this.refreshStats(this.world.run, true);
        this.toast(`修理 ${items.length} 件装备，花费 ${total} 金币`, 'good');
        this.sfx?.play('equip');
        this.queueSave();
        this.refreshUI();
        this.emitTest('game.equipmentRepaired', { count: items.length, cost: total });
        return { ok: true, count: items.length, cost: total };
    }

    useSkillPoint(skillId) {
        const profile = this.world.profile;
        if (!profile) return;
        const result = spendSkillPoint(profile, skillId);
        if (!result.ok) {
            this.toast(result.reason, 'warn');
            return;
        }
        // 加点后只重算属性并统一走一次面板刷新，避免每次点击触发两轮整页渲染。
        if (this.world.area === 'dungeon' && this.world.run) this.refreshStats(this.world.run, true);
        this.toast('技能点已分配', 'good');
        this.sfx?.play('levelup');
        this.queueSave();
        this.refreshUI();
        this.emitTest('game.skillupgraded', { skillId, rank: result.rank, skillPoints: profile.skillPoints });
    }

    /** 40 级后副属性加点：校验、写档案、地牢内立即刷新属性、存档并刷新面板。 */
    allocateSubAttr(key) {
        const profile = this.world.profile;
        if (!profile) return { ok: false, reason: 'no_profile' };
        const def = SUB_ATTRIBUTE_BY_ID[key];
        const result = spendSubAttrPoint(profile, key);
        if (!result.ok) {
            this.toast(result.reason || '无法分配副属性点', 'warn');
            this.refreshUI();
            return result;
        }
        if (this.world.area === 'dungeon' && this.world.run) this.refreshStats(this.world.run, true);
        const effect = def ? `+${def.perPoint}%` : '';
        this.toast(`副属性点已分配：${def?.name || key} ${effect}`, 'good');
        this.sfx?.play('levelup');
        this.queueSave();
        this.refreshUI();
        this.emitTest('game.subattrallocated', {
            key, points: result.value, available: result.available,
        });
        return result;
    }

    /** 读取当前余烬目录中的副属性洗点价格；目录没有该 code 视为渠道未开放。 */
    subAttrRespecOffer() {
        const paid = this.world.ui.paid;
        const product = (paid.catalog || [])
            .find((item) => item.kind === 'exchange' && item.code === SUB_ATTR_RESPEC_CODE);
        if (!product) return { open: false, cost: 0, product: null };
        const rawCost = (product.costs || [])
            .filter((item) => item.kind === 'currency' && item.key === 'ember')
            .reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
        const cost = rawCost > 0 ? rawCost : SUB_ATTR_RESPEC_FALLBACK_COST;
        return { open: true, cost, product };
    }

    /**
     * 副属性洗点（只收余烬币）：校验 → 目录扣费成功 → 清空并全额返还 → 存档。
     * 扣费失败绝不先清空已分配点数；paid.busy 防重复点击。
     */
    async respecSubAttr() {
        const profile = this.world.profile;
        const paid = this.world.ui.paid;
        if (!profile) return { ok: false, reason: 'no_profile' };
        if (paid.busy || paid.starting) return { ok: false, reason: 'busy' };
        const allocated = allocatedSubAttrPoints(profile);
        if (allocated <= 0) {
            this.toast('没有已分配的副属性点', 'warn');
            this.refreshUI();
            return { ok: false, reason: 'nothing_to_respec' };
        }
        if (!paid.ready) {
            this.toast(paid.error || '内购服务尚未就绪，请稍后重试', 'warn');
            this.refreshUI();
            return { ok: false, reason: 'not_ready' };
        }
        const offer = this.subAttrRespecOffer();
        if (!offer.open) {
            this.toast('当前渠道暂未开放余烬洗点', 'warn');
            this.refreshUI();
            return { ok: false, reason: 'not_available' };
        }
        const balance = walletAmount(paid.wallet, 'currency', 'ember');
        if (balance < offer.cost) {
            this.toast(`余烬币不足，需要 ${offer.cost}`, 'warn');
            this.refreshUI();
            return { ok: false, reason: 'insufficient' };
        }
        paid.busy = true;
        this.refreshUI();
        const result = await exchangeProduct(SUB_ATTR_RESPEC_CODE);
        paid.busy = false;
        if (!result.ok) {
            this.toast(result.error || '洗点扣费失败，未返还点数', 'warn');
            this.refreshUI();
            return { ok: false, reason: 'exchange_failed', error: result.error || '' };
        }
        // 扣费已成功：先同步余额，再清空已分配点数并全额返还。
        paid.wallet = result.wallet || paid.wallet;
        this.applyPaidWallet(paid.wallet, 'respec');
        let refunded = 0;
        try {
            refunded = respecSubAttributes(profile).refunded;
        } catch (error) {
            // 纯内存操作理论不会失败；若异常，保留付费结果并明确告警，禁止二次扣费重试。
            console.error('[GM] respecSubAttributes failed after payment', error);
            this.toast('扣费成功但洗点返还异常，请刷新后确认点数并联系客服', 'warn', true);
            this.queueSave();
            this.refreshUI();
            return { ok: false, reason: 'local_reset_failed', cost: offer.cost };
        }
        if (this.world.area === 'dungeon' && this.world.run) this.refreshStats(this.world.run, true);
        this.queueSave();
        this.toast(`洗点完成：返还 ${refunded} 点副属性点`, 'good', true);
        this.sfx?.play('levelup');
        this.refreshUI();
        this.emitTest('game.subattrrespec', { ok: true, refunded, cost: offer.cost });
        return { ok: true, refunded, cost: offer.cost };
    }

    /**
     * 营地装配技能分支。门禁：只有营地/菜单层可写；地牢/远征战斗内只读，不可切换。
     * 进入地牢时分支已快照到 run.skillBranches，此处回写档案不影响进行中的战斗。
     */
    setSkillBranch(skillId, branchId) {
        const profile = this.world.profile;
        if (!profile) return { ok: false, reason: 'no_profile' };
        const inCombat = this.world.area === 'dungeon' && !!this.world.run;
        if (inCombat) {
            this.toast('远征内不可更换技能分支，回营后再装配', 'warn');
            return { ok: false, reason: 'locked_in_run' };
        }
        const result = setProfileBranch(profile, skillId, branchId);
        if (!result.ok) {
            this.toast('无法装配该分支', 'warn');
            return result;
        }
        if (result.prev === result.branchId) {
            this.refreshUI();
            return { ok: true, unchanged: true, skillId, branchId: result.branchId };
        }
        this.toast(`已装配「${result.branchId}」路线`, 'good');
        this.sfx?.play('levelup');
        this.queueSave();
        this.refreshUI();
        this.emitTest('game.skillBranchChanged', { skillId, branchId: result.branchId });
        return result;
    }

    stashItem(itemId) {
        if (this.tutorial.protect(itemId)) { this.toast('教学材料先留在背包中，完成后即可存仓。', 'warn'); return; }
        const profile = this.world.profile;
        if (!profile) return;
        const result = moveToStash(profile, itemId);
        if (!result.ok) {
            this.toast(result.reason, 'warn');
            return;
        }
        this.world.ui.cube = this.world.ui.cube.filter((id) => id !== itemId);
        this.toast('已放入仓库', 'good');
        this.updateCubeRecipe();
        this.queueSave();
        this.refreshUI();
    }

    takeStashItem(itemId) {
        const profile = this.world.profile;
        if (!profile) return;
        const result = takeFromStash(profile, itemId);
        if (!result.ok) {
            this.toast(result.reason, 'warn');
            return;
        }
        this.toast('已取回背包', 'good');
        this.queueSave();
        this.refreshUI();
    }

    /** 背包装备存入账号级公共库（全角色共享；固定容量，不吃扩容）。 */
    stashSharedItem(itemId) {
        if (this.tutorial.protect(itemId)) { this.toast('教学材料先留在背包中，完成后即可存入公共库。', 'warn'); return; }
        const profile = this.world.profile;
        if (!profile) return;
        const result = moveToSharedStash(profile, this.sharedStash, itemId);
        if (!result.ok) {
            this.toast(result.reason, 'warn');
            return;
        }
        this.world.ui.cube = this.world.ui.cube.filter((id) => id !== itemId);
        this.toast('已存入公共库', 'good');
        this.updateCubeRecipe();
        this.queueSave();
        this.refreshUI();
    }

    /** 公共库物品取回到当前角色背包（装备限制仍按 canEquip 在穿戴时校验）。 */
    takeSharedItem(itemId) {
        const profile = this.world.profile;
        if (!profile) return;
        const result = takeFromSharedStash(profile, this.sharedStash, itemId);
        if (!result.ok) {
            this.toast(result.reason, 'warn');
            return;
        }
        this.toast('已从公共库取回背包', 'good');
        this.queueSave();
        this.refreshUI();
    }

    dropItem(itemId) {
        if (this.tutorial.protect(itemId)) { this.toast('教学物品暂不能丢弃，避免缺少材料。可先跳过教学。', 'warn'); return; }
        const profile = this.world.profile;
        const run = this.world.run;
        if (!profile) return;
        // 营地不是地牢：禁止丢物写入挂起远征的地面物，改为明确的本地反馈。
        if (this.world.area === 'camp') {
            this.toast('营地内不能丢下物品，请存入仓库或保留在背包。', 'warn');
            return;
        }
        const item = findItemById(profile.inventory, itemId);
        if (!item) return;
        removeItemById(profile.inventory, itemId, item.stack || 1);
        if (run) {
            const angle = Math.random() * Math.PI * 2;
            run.groundItems.push({
                id: uid('g'),
                item,
                x: run.player.x + Math.cos(angle) * 28,
                y: run.player.y + Math.sin(angle) * 28,
                born: 0,
                color: itemRarityColor(item),
            });
        }
        this.world.ui.cube = this.world.ui.cube.filter((id) => id !== itemId);
        this.updateCubeRecipe();
        this.queueSave();
        this.refreshUI();
    }

    /* ------------------------------------------------------------------ */
    /* 秘法熔炉                                                       */
    /* ------------------------------------------------------------------ */

    cubeItems() {
        return resolveCubeItems(this.world.profile, this.world.ui.cube);
    }

    cubeAdd(itemId) {
        const profile = this.world.profile;
        if (!profile || !itemId) return;
        if (itemId.indexOf('stack:') === 0) return this.cubeAddMaterial(itemId.slice(6));
        if (!findItemById(profile.inventory, itemId)) return;
        if (this.world.ui.cube.indexOf(itemId) >= 0) return;
        if (this.world.ui.cube.length >= 7) {
            this.toast('秘法熔炉最多放入 7 份物品', 'warn');
            return;
        }
        this.world.ui.cube.push(itemId);
        this.updateCubeRecipe();
        this.refreshUI();
    }

    cubeAddMaterial(key) {
        const profile = this.world.profile;
        const cube = this.world.ui.cube;
        if (!profile || !stackItemFromMaterialKey(key)) return;
        if (cube.length >= 7) { this.toast('秘法熔炉最多放入 7 份物品', 'warn'); return; }
        const unit = materialUnit(profile, key, cube, this.tutorial.active && this.tutorial.data.step === 'cube');
        if (!unit) { this.toast('该材料没有可用数量，已预留的材料不能重复使用', 'warn'); return; }
        cube.push({ id: uid('reservation'), materialKey: key, tutorialId: unit.tutorialId || '' });
        this.updateCubeRecipe();
        this.refreshUI();
    }

    cubeRemove(itemId) {
        // 每个预留凭证只占一槽，移除只释放预留，不加回库存。
        this.world.ui.cube = this.world.ui.cube.filter((entry) => (typeof entry === 'string' ? entry : entry.id) !== itemId);
        this.updateCubeRecipe();
        this.refreshUI();
    }

    cubeClear() {
        this.world.ui.cube = [];
        this.updateCubeRecipe();
        this.refreshUI();
    }

    updateCubeRecipe() {
        const items = this.cubeItems();
        const recipe = this.detectCubeRecipe(this.world.profile, items);
        this.world.ui.cubeRecipe = recipe ? {
            type: recipe.type,
            name: recipe.name,
            desc: recipe.desc,
            valid: recipe.valid !== false,
            reason: recipe.reason || '',
        } : null;
    }

    countOwnedSetPiece(profile, pieceKey) {
        if (!profile || !pieceKey) return 0;
        let n = 0;
        const match = (it) => it && it.setPieceKey === pieceKey;
        for (const it of profile.inventory || []) if (match(it)) n++;
        for (const it of profile.stash || []) if (match(it)) n++;
        for (const slot of Object.keys(profile.equipment || {})) if (match(profile.equipment[slot])) n++;
        return n;
    }

    countOwnedUnique(profile, uniqueKey) {
        if (!profile || !uniqueKey) return 0;
        let n = 0;
        const match = (it) => it && it.uniqueKey === uniqueKey;
        for (const it of profile.inventory || []) if (match(it)) n++;
        for (const it of profile.stash || []) if (match(it)) n++;
        for (const slot of Object.keys(profile.equipment || {})) if (match(profile.equipment[slot])) n++;
        return n;
    }

    detectCubeRecipe(profile, items) {
        if (!items.length) return null;
        const gems = items.filter((i) => i.kind === 'gem');
        const runes = items.filter((i) => i.kind === 'rune');
        const equips = items.filter((i) => i.kind !== 'gem' && i.kind !== 'rune' && i.kind !== 'shard');
        const perfect = gems.filter((g) => g.tier === 4);

        if (items.length === 3 && gems.length === 3 && gems.every((g) => g.gemKey === gems[0].gemKey && g.tier === gems[0].tier) && gems[0].tier < 4) {
            return {
                type: 'gemUp', name: '宝石升级',
                desc: `3 颗${gems[0].name} → 1 颗更高一级的同类型宝石`,
                items,
            };
        }
        if (items.length === 3 && runes.length === 3 && runes.every((r) => r.runeKey === runes[0].runeKey)) {
            const idx = RUNE_INDEX[runes[0].runeKey];
            if (idx >= 0 && idx < RUNES.length - 1) {
                return {
                    type: 'runeUp', name: '符文升级',
                    desc: `3 枚${runes[0].name} → 1 枚${RUNES[idx + 1].name}`,
                    items,
                };
            }
        }
        if (items.length === 3 && equips.length === 1 && perfect.length === 2 && equips[0].rarity === 'rare') {
            return {
                type: 'rerollRare', name: '重铸稀有装备',
                desc: '保留底材与物等，重新生成一件稀有装备的词缀',
                items,
            };
        }
        if (items.length === 3 && equips.length === 1 && runes.length === 1 && perfect.length === 1) {
            const eq = equips[0];
            const socketable = eq.kind !== 'amulet' && eq.kind !== 'ring';
            if (socketable && (eq.rarity === 'normal' || eq.rarity === 'superior') && (!eq.sockets || eq.sockets.length === 0)) {
                return {
                    type: 'socket', name: '打孔',
                    desc: '为白色/灰色底材随机打出 1～3 个孔',
                    items,
                };
            }
        }
        if (items.length === 7 && equips.length === 5 && equips.every((e) => e.rarity === 'rare') && perfect.length === 2) {
            return {
                type: 'unique', name: '暗金铸造',
                desc: '5 件稀有装备 + 2 颗完美宝石 → 随机暗金装备',
                items,
            };
        }
        // 重复暗金重铸：第二件及以上同名暗金 → 高阶符文 + 金币，回收重复库存。
        if (items.length === 1 && equips.length === 1 && equips[0].rarity === 'unique' && equips[0].uniqueKey) {
            const dup = equips[0];
            if (this.countOwnedUnique(profile, dup.uniqueKey) >= 2) {
                return {
                    type: 'recycleUnique', name: '暗金重铸',
                    desc: `重复的「${dup.name}」→ 高阶符文 + 重铸金币`,
                    items,
                };
            }
        }
        // 套装觉醒：投入一件重复的同名套装件，累积该套装觉醒进度（3 阶封顶）。
        if (items.length === 1 && equips.length === 1 && equips[0].rarity === 'set'
            && equips[0].setKey && equips[0].setPieceKey) {
            const piece = equips[0];
            const awake = getSetAwake(profile, piece.setKey);
            if (awake.tier < SET_AWAKE_MAX_TIER && this.countOwnedSetPiece(profile, piece.setPieceKey) >= 2) {
                return {
                    type: 'setAwake', name: '套装觉醒',
                    desc: `重复的「${piece.name}」→ 累积 ${piece.setName} 觉醒进度（${awake.tier}/${SET_AWAKE_MAX_TIER} 阶）`,
                    items,
                };
            }
        }
        return matchWorldstoneRecipe(profile, items, this.world?.area || '');
    }

    craftWorldstone(recipe) {
        if (this.worldstoneBusy) return { ok: false, reason: 'busy' };
        this.worldstoneBusy = true;
        try {
            const profile = this.world.profile;
            const shards = (recipe.items || []).filter((item) => item?.kind === 'shard');
            const equip = (recipe.items || []).find((item) => item && item.kind !== 'shard');
            if (!profile.worldstone) profile.worldstone = emptyWorldstone();
            if (recipe.type !== 'worldstoneCycle') {
                const live = findItemById(profile.inventory, equip?.id);
                if (!live) {
                    this.toast('当前放入的物品不构成有效配方', 'warn');
                    return { ok: false, reason: 'missing_item' };
                }
                if (!consumeMaterialUnits(profile, shards)) {
                    this.toast('世界之石碎片不足', 'warn');
                    return { ok: false, reason: 'materials' };
                }
                if (recipe.type === 'worldstoneEnhance') {
                    applyWorldstoneEnhance(live);
                    this.toast(`强化成功：${live.name} +${live.worldstoneTier}`, 'legend', true);
                } else {
                    applyWorldstoneUnbind(live);
                    this.toast(`解缚成功：${live.name} 需求等级变为 1`, 'legend', true);
                }
                this.sfx?.play('craft');
            } else {
                const previousDepth = Math.max(1, Math.round(Number(profile.maxDepth) || 1));
                if (!consumeMaterialUnits(profile, shards)) {
                    this.toast('世界之石碎片不足', 'warn');
                    return { ok: false, reason: 'materials' };
                }
                profile.worldstone.bestDepth = Math.max(profile.worldstone.bestDepth || 1, previousDepth);
                profile.worldstone.cycles = worldstoneCycleCount(profile) + 1;
                profile.maxDepth = 1;
                profile.selectedDepth = 1;
                this.world.run = null;
                this.clearRunCheckpointForSlot(this.activeSlot);
                const bonus = worldstoneSkillBonus(profile);
                const mods = worldstoneMonsterMultipliers(profile);
                const hp = Math.round((mods.hp - 1) * 100);
                const damage = Math.round((mods.damage - 1) * 100);
                const defense = Math.round((mods.defense - 1) * 100);
                this.toast(`世界轮回完成：第 ${profile.worldstone.cycles} 阶 · 全技能额外 +${bonus} · 怪物生命 +${hp}% / 伤害 +${damage}% / 防御 +${defense}%`, 'legend', true);
                this.sfx?.play('levelup');
                this.sfx?.play('craft');
            }
            this.world.ui.cube = [];
            this.world.ui.cubeRecipe = null;
            this.queueSave();
            if (recipe.type === 'worldstoneCycle') this.flushSave(true);
            this.refreshUI();
            return { ok: true, type: recipe.type };
        } finally {
            this.worldstoneBusy = false;
        }
    }

    cubeCraft(options = {}) {
        const profile = this.world.profile;
        if (!profile) return;
        const items = this.cubeItems();
        if (!this.tutorial.allowCraft(items)) return;
        const recipe = this.detectCubeRecipe(profile, items);
        if (!recipe || recipe.valid === false) {
            this.toast(recipe?.reason || '当前放入的物品不构成有效配方', 'warn');
            return { ok: false, reason: recipe ? 'invalid_recipe' : 'no_recipe' };
        }
        if (recipe.type === 'worldstoneCycle' && options?.confirmed !== true) {
            return { ok: false, reason: 'need_confirm' };
        }
        if (recipe.type === 'worldstoneEnhance' || recipe.type === 'worldstoneUnbind' || recipe.type === 'worldstoneCycle') {
            return this.craftWorldstone(recipe);
        }
        // 营地合成不写挂起远征的地面物；背包与仓库都满时在消耗前明确拦截。
        if (this.world.area === 'camp' && !canStorePaidItem(profile)) {
            this.toast('背包与仓库已满，请先腾出空间再合成。熔炉物品未被消耗。', 'warn');
            return;
        }
        const rng = this.rng;
        let result = null;
        let keepItem = null;
        if (recipe.type === 'gemUp') {
            const base = items[0];
            result = makeGem(base.gemKey, base.tier + 1);
            this.consumeCubeItems(recipe.items);
        } else if (recipe.type === 'runeUp') {
            const base = items[0];
            const idx = RUNE_INDEX[base.runeKey];
            result = makeRune(RUNES[idx + 1].key);
            this.consumeCubeItems(recipe.items);
        } else if (recipe.type === 'rerollRare') {
            const eq = recipe.items.find((i) => i.kind !== 'gem' && i.kind !== 'rune');
            result = createEquipment(rng, eq.ilvl, 'rare', eq.baseKey);
            if (eq.reqRemoved === true) {
                result.reqRemoved = true;
                result.req = 1;
            }
            this.consumeCubeItems(recipe.items);
        } else if (recipe.type === 'socket') {
            const eq = recipe.items.find((i) => i.kind !== 'gem' && i.kind !== 'rune');
            const base = BASE_BY_KEY[eq.baseKey];
            if (eq.kind === 'amulet' || eq.kind === 'ring' || (base?.sockets || 0) <= 0) {
                this.toast('项链与戒指不允许打孔', 'warn');
                return;
            }
            const max = Math.max(1, base?.sockets || 1);
            const n = Math.min(max, rng.int(1, 3));
            eq.maxSockets = n;
            eq.sockets = new Array(n).fill(null);
            keepItem = eq;
            this.consumeCubeItems(recipe.items.filter((i) => i !== eq));
            this.toast(`打孔成功：${eq.name} 获得 ${n} 个孔`, 'legend', true);
        } else if (recipe.type === 'unique') {
            const ilvl = Math.round(recipe.items.reduce((s, i) => s + (i.ilvl || 1), 0) / recipe.items.length);
            result = rollDropItem(rng, { ilvl: clamp(ilvl, 1, 95), rarity: 'unique', mf: 0, tier: 'boss' });
            this.consumeCubeItems(recipe.items);
            if (result && result.rarity !== 'unique') {
                this.toast('暗金铸造失败，得到了一件稀有装备。', 'warn');
            }
        } else if (recipe.type === 'setAwake') {
            const piece = recipe.items.find((i) => i.rarity === 'set');
            const res = addSetAwakeProgress(profile, piece.setKey);
            this.consumeCubeItems(recipe.items);
            if (res.ok) {
                this.toast(res.leveled
                    ? `${piece.setName} 觉醒升至 ${res.tier} 阶`
                    : `${piece.setName} 觉醒进度 +1（${res.progress}/${res.need}）`, 'legend', true);
            } else {
                this.toast(res.reason || '无法觉醒', 'warn');
            }
        } else if (recipe.type === 'recycleUnique') {
            const dup = recipe.items.find((i) => i.rarity === 'unique');
            result = rollRune(this.rng, dup.ilvl);
            const recycleGold = 150 + dup.ilvl * 10;
            profile.gold = Math.max(0, Math.round(Number(profile.gold) || 0)) + recycleGold;
            diagnostics?.gold('recycle_unique', profile.gold, recycleGold);
            this.consumeCubeItems(recipe.items);
            this.toast(`暗金重铸完成：${result.name} +${recycleGold} 金币`, 'legend', true);
        }
        this.world.ui.cube = [];
        if (result) {
            const added = addToInventory(profile, result);
            if (!added.ok) {
                // 营地产物只进入 profile/仓库，绝不写挂起远征的 groundItems。
                if (this.world.area === 'dungeon' && this.world.run) {
                    this.world.run.groundItems.push({
                        id: uid('g'), item: result,
                        x: this.world.run.player.x + 30, y: this.world.run.player.y,
                        born: 0, color: itemRarityColor(result),
                    });
                } else {
                    const stashed = addToStash(profile, result);
                    if (!stashed.ok) {
                        // 前置容量检查已保证至少一处有空间；仍失败时保留明确反馈而不是静默丢失。
                        this.toast('合成产物无法放入背包或仓库，请整理空间后重试。', 'warn');
                    }
                }
            }
            this.toast(`合成成功：${result.name}`, 'legend', true);
            this.sfx?.play('craft');
        } else if (keepItem) {
            this.sfx?.play('craft');
        }
        this.world.ui.cubeRecipe = null;
        this.tutorial.crafted(recipe.type, result, recipe.items);
        this.queueSave();
        this.refreshUI();
    }

    consumeCubeItems(items) {
        const profile = this.world.profile;
        if (!profile) return false;
        const materials = items.filter((item) => !!materialKey(item));
        const equipment = items.filter((item) => !materialKey(item));
        if (equipment.some((item) => !findItemById(profile.inventory, item.id))) return false;
        if (!consumeMaterialUnits(profile, materials)) return false;
        for (const item of equipment) removeItemById(profile.inventory, item.id, 1);
        return true;
    }

    socketGem(itemId, socketableId) {
        const profile = this.world.profile;
        if (!profile) return;
        const inventoryItem = findItemById(profile.inventory, itemId);
        const stashItem = findItemById(profile.stash, itemId);
        const equippedItem = Object.values(profile.equipment || {})
            .find((entry) => entry && entry.id === itemId) || null;
        const item = inventoryItem || stashItem || equippedItem;
        const key = typeof socketableId === 'string' && socketableId.indexOf('stack:') === 0 ? socketableId.slice(6) : '';
        const socketable = materialUnit(profile, key, this.world.ui.cube, itemId === profile.tutorial?.ids.base);
        if (!item || !socketable) {
            this.toast('找不到装备或可用镶嵌材料（熔炉预留份数不可使用）', 'warn');
            return;
        }
        if (!this.tutorial.allowSocket(itemId, socketable.tutorialId || socketable.id)) return;
        const result = socketItem(item, socketable, this.rng);
        if (!result.ok) {
            this.toast(result.reason, 'warn');
            return;
        }
        // 同步事务中已校验可用量；仅成功填孔后扣一份，不移除其它熔炉预留。
        consumeMaterialUnits(profile, [socketable]);
        this.updateCubeRecipe();
        if (this.world.area === 'dungeon' && this.world.run) this.refreshStats(this.world.run);
        if (result.runeword) {
            this.toast(`符文之语：${result.runeword.name}！${result.runeword.desc}`, 'legend', true);
            this.sfx?.play('runeword');
        } else {
            this.toast('镶嵌成功', 'good');
            this.sfx?.play('socket');
        }
        this.queueSave();
        this.refreshUI();
        this.emitTest('game:socket', { itemId, socketableId, runeword: result.runeword?.key || null });
        this.tutorial.socketed(itemId);
    }

    /* ------------------------------------------------------------------ */
    /* 调试 / 自测观察                                                    */
    /* ------------------------------------------------------------------ */

    snapshot() {
        const w = this.world;
        const run = w.run;
        const profile = w.profile;
        const camp = w.camp;
        const blessingSnap = run?.blessings ? blessingSnapshot(run.blessings) : null;
        return {
            screen: w.screen,
            area: w.area,
            state: this.state ? this.state.state : null,
            campLoaded: !!camp,
            campStation: camp?.nearStation || '',
            campX: camp ? Math.round(camp.player.x) : 0,
            campY: camp ? Math.round(camp.player.y) : 0,
            campLayoutOk: camp ? this.campViewSnapshot()?.layoutOk === true : false,
            runSuspended: w.area === 'camp' && !!run,
            classId: profile?.classId || null,
            level: profile?.level || 0,
            gold: profile?.gold || 0,
            depth: run?.depth || 0,
            seed: run?.seed || 0,
            hp: run ? Math.round(run.player.hp) : 0,
            maxHp: run ? Math.round(run.stats.maxLife) : 0,
            mana: run ? Math.round(run.player.mana) : 0,
            maxMana: run ? Math.round(run.stats.maxMana) : 0,
            monsters: run ? run.monsters.filter((m) => !m.dead).length : 0,
            bossHp: run?.boss && !run.boss.dead ? Math.round(run.boss.hp) : 0,
            revealRadius: run ? run.stats.revealRadius : 0,
            groundItems: run ? run.groundItems.length : 0,
            interactables: run ? run.interactables.length : 0,
            eventName: run?.event?.name || '',
            eventId: run?.event?.id || '',
            eventActive: run ? (run.interactables || []).filter((entry) => (
                entry.kind === 'random_event' && entry.state === 'idle' && entry.available === true
            )).length : 0,
            eventResolved: run?.event?.resolved === true,
            inventory: profile ? profile.inventory.length : 0,
            stash: profile ? profile.stash.length : 0,
            stashCapacity: profile ? stashCapacity(profile) : 0,
            equipment: profile ? Object.keys(profile.equipment).filter((k) => profile.equipment[k]).length : 0,
            paidReady: w.ui.paid.ready,
            paidBusy: w.ui.paid.busy,
            ember: walletAmount(w.ui.paid.wallet, 'currency', 'ember'),
            paidPending: !!w.ui.paid.pendingOrder,
            paidLastService: w.ui.paid.lastService?.code || '',
            activeSlot: w.meta.activeSlot,
            maxSlots: w.meta.maxSlots,
            baseSlots: w.meta.baseSlots,
            characterSlotBonus: w.meta.characterSlotBonus,
            slotCount: (w.meta.slots || []).filter((slot) => !slot.empty).length,
            adReady: w.ui.ads.ready,
            adCount: w.ui.ads.count,
            adLimit: w.ui.ads.limit,
            adBusy: w.ui.ads.busy,
            adMock: w.ui.ads.mock,
            adLastStatus: w.ui.ads.last?.status || 'none',
            skillPoints: profile?.skillPoints || 0,
            skills: profile ? Object.assign({}, profile.skills) : {},
            skillBranches: profile ? Object.assign({}, profile.skillBranches || {}) : {},
            openPanel: w.ui.openPanel,
            exitActive: run?.exitActive || false,
            kills: run?.kills || 0,
            time: Math.round(run?.elapsed || 0),
            questMode: run?.quests?.mode || 'none',
            questMainActive: run?.quests?.mainActive === true,
            questMainState: findMainTarget(run)?.state || '',
            questBraziers: this.questPanelSnapshot().main?.steps?.[0]?.progress || 0,
            questSideState: findSideTarget(run)?.state || '',
            questCleared: run?.cleared === true,
            questPending: profile?.quest?.pending?.length || 0,
            firstClears: profile?.quest?.firstClears?.slice() || [],
            maxDepth: profile?.maxDepth || 0,
            echoStacks: profile?.quest?.echo?.stacks || 0,
            blessingCount: blessingSnap?.count || 0,
            blessingIds: blessingSnap ? blessingSnap.list.map((entry) => entry.id) : undefined,
            blessingRanks: blessingSnap ? blessingSnap.list.map((entry) => entry.rank) : undefined,
            blessingTags: blessingSnap ? blessingSnap.tags : undefined,
            blessingResonances: blessingSnap ? blessingSnap.resonances : undefined,
            blessingDraftOpen: !!w.ui.blessingDraft,
            blessingPanelOpen: w.ui.blessingPanel === true,
            blessingRerolls: w.ui.blessingDraft?.rerollsLeft || 0,
            blessingAdRerolls: w.ui.blessingDraft?.adRerollsLeft || 0,
            blessingShrines: run?.blessingShrines || 0,
            runGuardActive: profile?.runGuard?.active === true,
            checkpointDepth: w.runCheckpoint?.depth || 0,
            checkpointSavedAt: w.runCheckpoint?.savedAt || 0,
            checkpointSpent: run?.checkpointSpent === true,
            bossExclusive: run?.bossExclusive?.name || '',
            bossExclusiveFirst: run?.bossExclusive?.first === true,
            bossExclusiveKeys: profile?.bossExclusiveKeys?.slice() || [],
            // 首局黄金十分钟：一次性里程碑与本次远征的保底掉落，供只读观察。
            milestones: profile?.milestones ? { ...profile.milestones } : null,
            openingFirstMagic: run?.openingFirstMagic?.name || '',
            openingFirstMagicRarity: run?.openingFirstMagic?.rarity || '',
            openingGuardian: run?.openingGuardian?.name || '',
            openingGuardianRarity: run?.openingGuardian?.rarity || '',
            openingGuardianShown: run?.openingGuardianShown === true,
        };
    }

    /* ------------------------------------------------------------------ */
    /* 职业试玩：临时档案 + 木桩 + 自动一套技能，不写存档                    */
    /* ------------------------------------------------------------------ */

    startClassDemo(classId = 'sorceress', slotIndex = null) {
        if (this.demoActive || this.world.demoState?.active) return { ok: false, reason: 'busy' };
        if (this.world.run) return { ok: false, reason: 'in_game' };
        const cls = getClass(classId);
        const empty = this.firstEmptySlot();
        const requested = Number.isInteger(slotIndex) ? slotIndex : -1;
        const slot = requested >= 0 && requested < this.maxSlots && !this.savedProfiles[requested]
            ? requested : empty;
        const profile = createProfile(cls.id);
        // 试玩不接教学、不写角色槽；技能临时全开，只影响演示。
        profile.tutorial = null;
        for (const skill of cls.skills) profile.skills[skill.id] = 1;
        this.demoActive = true;
        this.world.demoState = {
            active: true, finished: false, classId: cls.id, className: cls.name,
            slot, remainingMs: 15000, totalMs: 15000, castIndex: 0, castTimer: 0,
            casts: 0, ticks: 0, dummyId: '', dummyHp: 0, dummyMaxHp: 0,
        };
        this.world.profile = profile;
        this.world.run = null;
        this.world.camp = null;
        this.world.area = 'dungeon';
        this.world.screen = 'playing';
        this.world.ui.openPanel = null;
        this.world.ui.panelReturn = null;
        this.world.ui.campAccess = false;
        this.world.ui.blessingDraft = null;
        this.world.ui.blessingPanel = false;
        this.world.ui.death = null;
        this.world.ui.finale = null;
        this.world.view.prompt = '';
        this.world.view.canPickup = false;
        this.startRun(profile, 1, { seed: 0xC1A55D3, initialBlessings: [], demo: true, noCheckpoint: true });
        const run = this.world.run;
        if (!run) {
            this.cancelClassDemo();
            return { ok: false, reason: 'no_run' };
        }
        run.demo = true;
        run.monsters = [];
        run.boss = null;
        run.groundItems = [];
        run.interactables = [];
        run.exitActive = false;
        run.cleared = false;
        run.clearCommitted = false;
        run.checkpointSpent = true;
        if (run.quests) {
            run.quests.mode = QUEST_MODE.LEGACY;
            run.quests.mainActive = false;
            run.quests.targets = [];
            run.quests.ended = true;
        }
        const p = run.player;
        p.hp = run.stats.maxLife;
        p.mana = run.stats.maxMana;
        p.invuln = 999999;
        const offsets = [[96, 0], [0, 96], [-96, 0], [0, -96], [72, 56], [-72, 56]];
        const spot = offsets.find(([dx, dy]) => isWalkable(run.map, p.x + dx, p.y + dy, 16)) || [96, 0];
        const dummy = this.createMonster(MONSTERS[0], p.x + spot[0], p.y + spot[1], 1, 'normal', run.rng);
        Object.assign(dummy, {
            name: '训练木桩', demoDummy: true, hp: 999999, maxHp: 999999,
            damage: 0, defense: 0, exp: 0, gold: 0, speed: 0, aggroRange: 0,
            aggroed: false, attackTimer: 1e9, dodge: 0, isElite: false, isChampion: false,
        });
        dummy.facingDir = { x: -1, y: 0 };
        run.monsters.push(dummy);
        this.world.demoState.dummyId = dummy.id;
        this.world.demoState.dummyHp = dummy.hp;
        this.world.demoState.dummyMaxHp = dummy.maxHp;
        p.facing = norm(dummy.x - p.x, dummy.y - p.y);
        run.camera.x = p.x;
        run.camera.y = p.y;
        markVisibility(run.map, p.x, p.y, run.stats.revealRadius || 8.5);
        this.state.setState('playing');
        this.emitTest('classdemo.started', {
            classId: cls.id, slot, dummyId: dummy.id, skills: cls.skills.length,
        });
        this.notify();
        return { ok: true, classId: cls.id, slot, dummyId: dummy.id };
    }

    updateClassDemo(dt) {
        const st = this.world.demoState;
        if (!st || !st.active) return;
        st.ticks = (st.ticks || 0) + 1;
        st.remainingMs = Math.max(0, st.remainingMs - dt);
        const run = this.world.run;
        const p = run?.player;
        if (p && run?.stats) {
            p.hp = run.stats.maxLife;
            p.invuln = 999999;
        }
        st.castTimer -= dt;
        if (st.castTimer <= 0) {
            st.castTimer = 2100;
            this.demoCastNext();
        }
        if (st.remainingMs <= 0) this.finishClassDemo();
    }

    demoCastNext() {
        const st = this.world.demoState;
        const run = this.world.run;
        if (!st || !run) return;
        const dummy = (run.monsters || []).find((entry) => entry.demoDummy && !entry.dead);
        if (!dummy) return;
        const cls = getClass(st.classId);
        // 闪现类技能会让演示角色离开原地，不计入自动演示。
        const demoSkills = cls.skills.filter((skill) => skill.type !== 'blink');
        if (!demoSkills.length) return;
        const skill = demoSkills[st.castIndex % demoSkills.length];
        const index = cls.skills.indexOf(skill);
        st.castIndex += 1;
        const p = run.player;
        p.mana = run.stats.maxMana;
        p.skillCd = {};
        p.facing = norm(dummy.x - p.x, dummy.y - p.y);
        this.castSkill(index, p.facing);
        st.casts = (st.casts || 0) + 1;
        this.emitTest('classdemo.cast', { skill: skill.id, index, casts: st.casts });
    }

    finishClassDemo() {
        const st = this.world.demoState;
        if (!st || st.finished) return { ok: false, reason: 'already_finished' };
        st.active = false;
        st.finished = true;
        st.remainingMs = 0;
        if (this.state.is('playing')) this.state.setState('paused');
        this.emitTest('classdemo.finished', { classId: st.classId, casts: st.casts });
        this.notify();
        return { ok: true, classId: st.classId, casts: st.casts };
    }

    cancelClassDemo() {
        if (!this.world.demoState && !this.demoActive) return { ok: false, reason: 'inactive' };
        this.demoActive = false;
        this.world.demoState = null;
        this.world.profile = null;
        this.world.run = null;
        this.world.camp = null;
        this.world.area = 'menu';
        this.world.screen = 'menu';
        this.world.ui.openPanel = null;
        this.world.ui.panelReturn = null;
        this.world.ui.campAccess = false;
        this.world.ui.blessingDraft = null;
        this.world.ui.blessingPanel = false;
        this.world.ui.death = null;
        this.world.ui.finale = null;
        this.world.view.prompt = '';
        this.world.view.canPickup = false;
        this.world.view.skillAim = null;
        this.world.view.shake = 0;
        if (!this.state.is('menu')) this.state.setState('menu');
        this.emitTest('classdemo.cancelled', {});
        this.notify();
        return { ok: true };
    }

    startFromClassDemo() {
        if (this.saveBlocked) {
            this.toast(this.saveNotice, 'warn', true);
            return { ok: false, reason: 'save_blocked' };
        }
        const st = this.world.demoState;
        if (!st) return { ok: false, reason: 'inactive' };
        const slot = Number.isInteger(st.slot) && st.slot >= 0 ? st.slot : this.firstEmptySlot();
        if (slot < 0 || slot >= this.maxSlots || this.savedProfiles[slot]) {
            this.toast('没有可用角色槽：请先清空一个槽位再开始。', 'warn');
            return { ok: false, reason: 'slot' };
        }
        const classId = st.classId;
        this.cancelClassDemo();
        this.startNewGame(classId, false, slot, { direct: true });
        if (!this.world.profile) return { ok: false, reason: 'write_failed' };
        this.emitTest('classdemo.start', { classId, slot, depth: 1 });
        return { ok: true, classId, slot, depth: 1, draft: !!this.world.ui.blessingDraft };
    }

    debugStart(classId, slotIndex = null) {
        // 调试/GM 直达：不再先回营地，直接进入第 1 层，便于自测战斗与分支。
        this.startNewGame(classId, true, slotIndex, { direct: true });
    }

    /** 自测夹具：准备一套真实物品，用于验证镶嵌、符文之语与方块配方。 */
    debugItemLab() {
        if (!this.world.run || !this.world.profile) this.debugStart('sorceress');
        const profile = this.world.profile;
        if (!profile) return null;
        profile.inventory = [];
        const rng = createRng(makeSeed());
        const staff = createEquipment(rng, 24, 'normal', 'staff1');
        staff.rarity = 'normal';
        staff.name = staff.baseName;
        staff.maxSockets = 2;
        staff.sockets = [null, null];
        staff.value = 300;
        const runes = [makeRune('Tir'), makeRune('Ral')];
        const gems = [makeGem('ruby', 2), makeGem('ruby', 2), makeGem('ruby', 2)];
        const rare = createEquipment(rng, 26, 'rare');
        const perfects = [makeGem('diamond', 4), makeGem('diamond', 4)];
        for (const it of [staff, ...runes, ...gems, rare, ...perfects]) {
            addToInventory(profile, it);
        }
        this.world.ui.cube = [];
        this.world.ui.cubeRecipe = null;
        this.world.ui.shopBuilt = false;
        this.world.ui.shopStock = [];
        this.refreshStats(this.world.run);
        this.queueSave();
        this.refreshUI();
        this.emitTest('game.lab', { items: profile.inventory.length });
        return this.snapshot();
    }

    /** 自测夹具：填满背包与仓库，用于验证滚动位置、格子尺寸与详情更新。 */
    debugInventoryLab() {
        if (!this.world.profile) this.debugStart('sorceress');
        const profile = this.world.profile;
        if (!profile) return null;
        const bases = ['staff0', 'sword0', 'axe0', 'armor0', 'helm0', 'shield0', 'boots0'];
        const rng = createRng(makeSeed());
        profile.inventory = [];
        profile.stash = [];
        for (let i = 0; i < 50; i++) {
            const item = createEquipment(rng, 1 + (i % 12), i % 6 === 0 ? 'magic' : 'normal', bases[i % bases.length]);
            addToInventory(profile, item);
        }
        for (let i = 0; i < 60; i++) {
            const item = createEquipment(rng, 1 + (i % 12), i % 7 === 0 ? 'rare' : 'normal', bases[i % bases.length]);
            addToStash(profile, item);
        }
        this.world.ui.cube = [];
        this.world.ui.cubeRecipe = null;
        if (this.world.run) this.refreshStats(this.world.run);
        this.queueSave();
        this.refreshUI();
        return { ok: true, inventory: profile.inventory.length, stash: profile.stash.length };
    }

    /** 自测夹具：保留满仓库并清空背包，用于验证仓库滚动与取回。 */
    debugStashLab() {
        const result = this.debugInventoryLab();
        if (!result) return null;
        const profile = this.world.profile;
        profile.inventory = [];
        if (this.world.run) this.refreshStats(this.world.run);
        this.queueSave();
        this.refreshUI();
        return { ok: true, inventory: 0, stash: profile.stash.length };
    }

    /** 自测夹具：装备一双带 1 空孔的白靴，并把一枚符文放进仓库，验证装备镶嵌入口。 */
    debugSocketLab() {
        if (!this.world.run || !this.world.profile) this.debugStart('sorceress');
        const profile = this.world.profile;
        if (!profile) return { ok: false, reason: 'no_profile' };
        profile.inventory = [];
        profile.stash = [];
        const rng = createRng(makeSeed());
        const boots = createEquipment(rng, 1, 'normal', 'boots0');
        boots.rarity = 'normal';
        boots.name = boots.baseName;
        boots.maxSockets = 1;
        boots.sockets = [null];
        boots.value = 80;
        const added = addToInventory(profile, boots);
        if (!added.ok) return { ok: false, reason: added.reason || 'inventory_full' };
        this.equip(boots.id);
        const rune = makeRune('Tir');
        const stashed = addToStash(profile, rune);
        if (!stashed.ok) return { ok: false, reason: stashed.reason || 'stash_full' };
        this.refreshUI();
        return {
            ok: true,
            bootsId: boots.id,
            runeId: rune.id,
            runeName: rune.name,
            equipped: profile.equipment?.boots?.id === boots.id,
            socketCount: profile.equipment?.boots?.sockets?.length || 0,
        };
    }

    /** 自测夹具：进入真实地牢并在一侧生成一只普通怪，用于验证真实攻击与击杀路径。 */
    debugArena(classId) {
        if (!this.world.run || !this.world.profile) this.debugStart(classId || 'sorceress');
        const run = this.world.run;
        if (!run) return null;
        const p = run.player;
        const offsets = [
            [82, 0], [0, 82], [-82, 0], [0, -82],
            [64, 48], [64, -48], [-64, 48], [-64, -48],
        ];
        let spot = null;
        for (const [dx, dy] of offsets) {
            if (isWalkable(run.map, p.x + dx, p.y + dy, 16)) {
                spot = { x: p.x + dx, y: p.y + dy };
                break;
            }
        }
        if (!spot) spot = { x: p.x + 82, y: p.y };
        const template = MONSTERS[0];
        const m = this.createMonster(template, spot.x, spot.y, 1, 'normal', this.rng);
        m.aggroed = true;
        m.attackTimer = 1600;
        run.monsters.push(m);
        p.facing = norm(spot.x - p.x, spot.y - p.y);
        this.emitTest('game.arena', { monster: m.id });
        this.notify();
        return this.snapshot();
    }

    debugMove(x, y) {
        this.testMove = { x, y };
    }

    debugStop() {
        this.testMove = null;
    }

    debugAttack(dx, dy) {
        if (!this.world.run) return;
        this.basicAttack(this.world.run, norm(dx || 1, dy || 0));
    }

    debugCast(index, dx, dy) {
        this.castSkill(index, norm(dx || 1, dy || 0));
    }

    /** 自测夹具：准备两件无孔白板，用于验证随机打孔与满孔服务。 */
    debugPaidServiceLab() {
        if (!this.world.run || !this.world.profile) this.debugStart('sorceress');
        const profile = this.world.profile;
        const rng = createRng(makeSeed());
        for (const baseKey of ['armor0', 'staff0']) {
            const item = createEquipment(rng, 1, 'normal', baseKey);
            item.sockets = [];
            item.maxSockets = BASE_BY_KEY[baseKey]?.sockets || 0;
            item.name = item.baseName;
            addToInventory(profile, item);
        }
        this.queueSave();
        this.refreshUI();
        return this.snapshot();
    }

    /** 自测夹具：装备一件低耐久护甲并准备金币；修理仍走真实营地入口。 */
    debugDurabilityLab() {
        if (!this.world.run || !this.world.profile) this.debugStart('sorceress');
        const profile = this.world.profile;
        if (!profile) return { ok: false, reason: 'no_profile' };
        const rng = createRng(makeSeed());
        const armor = createEquipment(rng, 6, 'normal', 'armor0');
        const max = Math.max(1, Number(armor.maxDurability) || 1);
        armor.durability = Math.max(1, Math.round(max * 0.4));
        const added = addToInventory(profile, armor);
        if (!added.ok) return { ok: false, reason: added.reason || 'inventory_full' };
        const before = Number(profile.gold) || 0;
        profile.gold = Math.max(Number(profile.gold) || 0, 1200);
        diagnostics?.gold('debug_durability', profile.gold, profile.gold - before);
        this.equip(armor.id);
        this.queueSave();
        this.refreshUI();
        const status = durabilityStatus(profile.equipment.armor);
        return {
            ok: !!status,
            armorId: armor.id,
            slot: 'armor',
            current: status?.current || 0,
            max: status?.max || 0,
            gold: profile.gold,
        };
    }

    /** 自测夹具：向背包加入一件 1 级可装备护甲，用于验证装备按钮路径。 */
    debugEquipItem() {
        const profile = this.world.profile;
        if (!profile) return null;
        const rng = createRng(makeSeed());
        const item = createEquipment(rng, 1, 'normal', 'armor0');
        addToInventory(profile, item);
        this.refreshUI();
        return this.snapshot();
    }

    /** 自测夹具：在玩家脚边放一件可拾取物品，用于验证拾取按钮的显示条件。 */
    debugPickupNearby() {
        const run = this.world.run;
        if (!run) return null;
        run.groundItems.push({
            id: uid('g'),
            item: makeRune('El'),
            x: run.player.x + 24,
            y: run.player.y,
            born: 0,
            color: '#f2e6c8',
        });
        this.updatePrompt(run);
        this.notify();
        return this.snapshot();
    }

    /**
     * 自测夹具：通过真实的 20% 头盔生成规则取得一件带照亮的魔法头盔，并走真实装备流程穿上。
     * 用于验证头盔照亮会实际提高当前角色的驱散迷雾半径。
     */
    debugEquipLightHelmet() {
        const profile = this.world.profile;
        if (!profile) return { ok: false, reason: 'no_profile' };
        const rng = createRng(makeSeed());
        let item = null;
        for (let i = 0; i < 200; i++) {
            const candidate = createEquipment(rng, 30, 'magic', 'helm0');
            if ((candidate.mods || []).some((m) => m.stat === 'revealBonus')) {
                item = candidate;
                break;
            }
        }
        if (!item) return { ok: false, reason: 'no_light_roll' };
        const added = addToInventory(profile, item);
        if (!added.ok) return { ok: false, reason: added.reason || 'inventory_full' };
        this.equip(item.id);
        const bonus = (item.mods || []).find((m) => m.stat === 'revealBonus')?.value || 0;
        return {
            ok: true,
            itemId: item.id,
            name: item.name,
            bonus,
            revealRadius: this.world.run?.stats?.revealRadius || 0,
        };
    }

    /**
     * 自测夹具：通过真实装备生成路径批量生成头盔，统计照亮范围的出现率与数值。
     * 用于验证“蓝色及以上仅 20% 概率、+1/+2 格、最多 +2”，并覆盖普通/精良的 0% 对照。
     */
    debugHelmetLightLab(samples = 250) {
        const n = clamp(Math.round(Number(samples) || 250), 50, 2000);
        const rng = createRng(0x51a7c0de);
        const buckets = {};
        const sample = (rarity, make) => {
            const bucket = { count: 0, withLight: 0, rate: 0, min: 0, max: 0, invalid: 0 };
            for (let i = 0; i < n; i++) {
                const item = make();
                bucket.count++;
                if (!item || item.slot !== 'helm') {
                    bucket.invalid++;
                    continue;
                }
                const mod = (item.mods || []).find((m) => m.stat === 'revealBonus');
                if (!mod) continue;
                bucket.withLight++;
                bucket.min = bucket.min ? Math.min(bucket.min, mod.value) : mod.value;
                bucket.max = Math.max(bucket.max, mod.value);
                if (mod.value < 1 || mod.value > 2) bucket.invalid++;
            }
            bucket.rate = bucket.count ? bucket.withLight / bucket.count : 0;
            buckets[rarity] = bucket;
        };

        sample('magic', () => createEquipment(rng, 30, 'magic', 'helm1'));
        sample('rare', () => createEquipment(rng, 30, 'rare', 'helm1'));
        let setHelm = null;
        for (const set of SETS) {
            for (const piece of set.pieces) {
                if (BASE_BY_KEY[piece.baseKey]?.slot === 'helm') {
                    setHelm = { set, piece };
                    break;
                }
            }
            if (setHelm) break;
        }
        if (setHelm) sample('set', () => createSetItem(rng, setHelm.set, setHelm.piece, 30));
        const uniqueHelm = UNIQUES.find((entry) => BASE_BY_KEY[entry.baseKey]?.slot === 'helm');
        if (uniqueHelm) sample('unique', () => createUniqueItem(rng, uniqueHelm, 30));
        sample('normal', () => createEquipment(rng, 30, 'normal', 'helm1'));
        sample('superior', () => createEquipment(rng, 30, 'superior', 'helm1'));

        const bluePlus = ['magic', 'rare', 'set', 'unique'];
        const counts = bluePlus.map((key) => buckets[key]).filter(Boolean);
        return {
            samplesPerRarity: n,
            buckets,
            bluePlus: {
                count: counts.reduce((sum, b) => sum + b.count, 0),
                withLight: counts.reduce((sum, b) => sum + b.withLight, 0),
                maxBonus: counts.reduce((max, b) => Math.max(max, b.max), 0),
                invalid: counts.reduce((sum, b) => sum + b.invalid, 0),
            },
            normalSuperiorWithLight: (buckets.normal?.withLight || 0) + (buckets.superior?.withLight || 0),
        };
    }

    /* ------------------------------------------------------------------ */
    /* GM / 自测调试入口（仅本地与预览调试，不作为发布业务流程依赖）          */
    /* ------------------------------------------------------------------ */

    /** GM：启动指定职业，拉到 10 级、全技能点满并把分支快照进战斗。 */
    debugGm(classId = 'sorceress') {
        this.debugStart(classId);
        // 直达路径会先弹出初始祝福选择；GM 自测直接跳过，确保 run 已建立。
        if (this.world.ui.blessingDraft) this.skipBlessingDraft();
        // 自测环境跳过新手引导，避免教学步骤拦截战斗操作。
        if (this.tutorial.active) this.tutorial.skip();
        const profile = this.world.profile;
        const run = this.world.run;
        if (!profile || !run) return { ok: false, reason: 'no_run' };
        let ups = 0;
        while (profile.level < 10) ups += addExperience(profile, expToNext(profile.level));
        this.levelUp(run, ups);
        const cls = getClass(profile.classId);
        for (const skill of cls.skills) profile.skills[skill.id] = Math.max(profile.skills[skill.id] || 0, 3);
        profile.skillPoints = 0;
        snapshotBranchesToRun(profile, run);
        this.refreshStats(run);
        this.notify();
        combatLog('[GM] 启动', profile.classId, '等级', profile.level, '技能', { ...profile.skills });
        return this.debugGmInspect();
    }

    /** GM：把某技能切到指定分支并刷新战斗快照。 */
    debugGmBranch(skillId, branchId) {
        const profile = this.world.profile;
        const run = this.world.run;
        if (!profile || !run) return { ok: false, reason: 'no_run' };
        const res = setProfileBranch(profile, skillId, branchId);
        if (!res.ok) return res;
        snapshotBranchesToRun(profile, run);
        this.refreshStats(run);
        this.notify();
        combatLog('[GM] 分支', skillId, '=>', res.branchId);
        return res;
    }

    /** GM：清空怪物，在玩家前方生成 n 只高血量普通怪。 */
    debugGmArena(n = 3, hp = 10000) {
        const run = this.world.run;
        if (!run) return { ok: false, reason: 'no_run' };
        run.monsters = [];
        const p = run.player;
        const spots = [[96, 0], [0, 96], [-96, 0], [0, -96], [72, 64], [72, -64], [-72, 64], [-72, -64]];
        for (let i = 0; i < Math.min(n, spots.length); i += 1) {
            const [dx, dy] = spots[i];
            const m = this.createMonster(MONSTERS[0], p.x + dx, p.y + dy, run.depth, 'normal', this.rng);
            m.hp = m.maxHp = hp;
            m.speed = 0;
            m.aggroed = true;
            m.aggroRange = 0;
            run.monsters.push(m);
        }
        this.notify();
        combatLog('[GM] 生成怪物', run.monsters.length,
            run.monsters.map((m) => ({ id: m.id, hp: Math.round(m.hp) })));
        return this.debugGmInspect();
    }

    /** GM：读取当前战斗状态快照（玩家/怪物/通道/区域/冷却/分支）。 */
    debugGmInspect() {
        const w = this.world;
        const run = w.run;
        const profile = w.profile;
        if (!run) return { ok: false, reason: 'no_run' };
        const cls = profile ? getClass(profile.classId) : null;
        const branches = {};
        if (cls) for (const s of cls.skills) branches[s.id] = this.activeBranchForSkill(s).id;
        return {
            ok: true,
            state: this.state ? this.state.state : null,
            screen: w.screen,
            area: w.area,
            player: {
                hp: Math.round(run.player.hp),
                maxHp: Math.round(run.stats.maxLife),
                mana: Math.round(run.player.mana),
                maxMana: Math.round(run.stats.maxMana),
                channels: (run.player.channels || []).map((c) => ({
                    kind: c.kind, skillIndex: c.skillIndex, until: c.until, nextTick: c.nextTick,
                })),
                buffs: run.player.buffs.map((b) => ({ id: b.id, until: b.until })),
                skillCd: { ...run.player.skillCd },
                slowUntil: run.player.slowUntil || 0,
                slowAmount: run.player.slowAmount || 0,
            },
            monsters: run.monsters.filter((m) => !m.dead)
                .map((m) => ({ id: m.id, hp: Math.round(m.hp), maxHp: Math.round(m.maxHp), slowUntil: m.slowUntil || 0, rootUntil: m.rootUntil || 0 })),
            telegraphs: (run.telegraphs || []).map((t) => ({
                type: t.type || 'enemy', x: Math.round(t.x), y: Math.round(t.y),
                radius: Math.round(t.radius || 0), wave: t.wave, waves: t.waves, until: t.until,
            })),
            projectiles: (run.projectiles || []).length,
            branches,
            skillRanks: profile ? { ...profile.skills } : {},
            time: this.time,
        };
    }
}
