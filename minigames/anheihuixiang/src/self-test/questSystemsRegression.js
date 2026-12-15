/**
 * 任务底座与 S02.2 交互对象领域回归：纯函数 + 真实控制器入口，不接触 DOM 或假奖励。
 * 运行后返回 assertions/failures/failedCases，供预览自测读取。
 */
import { createProfile, sanitizeProfile } from '../game/player.js';
import { MAP_W } from '../game/dungeon.js';
import { createEquipment, materialKey } from '../game/itemFactory.js';
import { createRng, hashString } from '../game/rng.js';
import {
    sanitizeQuestProfile, reconcileMaxDepth,
    createRunQuestState, QuestController, boundFactPayload,
    addInteractable, objectInteractCandidates, rankInteractCandidates,
    commitInteractable, cancelInteractChannels, tickInteractChannels,
    interactableSnapshot, claimPendingReward, targetSnapshot,
    beginFloorQuest, activateMainQuest, syncQuestObjects, findMainTarget, findSideTarget,
    commitMainReward, commitTargetReward, floorQuestSnapshot,
    generateSideQuests, acceptSideQuest, abandonSideQuest, tickSideQuests, commitChapterReward,
    commitDeferredChapterReward, choosePendingReward,
} from '../game/quests.js';
import {
    QUEST_FACT_TYPES, QUEST_FACT_ORIGINS, QUEST_MODE, QUEST_LIMITS, TUTORIAL_END_HINT,
    QUEST_INTERACT, QUEST_OBJECT_ROLES, QUEST_MAIN_D1, QUEST_SIDE_D1, QUEST_TARGET_KINDS,
    QUEST_SIDE_STATES, QUEST_SIDE_TEMPLATES, chapterForDepth, isChapterEndDepth,
    chapterReceiptKey, ritualForDepth, bossKeyForDepth, sideTemplateById,
    questModeForDepth, isCoveredDepth, mainReceiptKey, sideReceiptKey,
    chapterHasSeal, chapterRewardDeferred, QUEST_TITLE_FINALE, QUEST_ENDLESS_UNLOCK_DEPTH,
    QUEST_PENDING_KINDS, QUEST_CHAPTERS, QUEST_SIDE_LIMITS, QUEST_REWARD,
    mainRewardGold, sideRewardGold,
    QUEST_GUIDE, QUEST_GUIDE_ENTRY, QUEST_GUIDE_FIRST_SIDE, QUEST_CODEX,
} from '../game/data/quests.js';
import { BOSS_BY_KEY } from '../game/data/monsters.js';
import {
    chapterTimeline, sealSlots, rewardPreview, voiceCandidates, voiceBlockedReason,
    recommendNext, deathAdvice, pendingEntryLabel, questFunnel,
} from '../game/guidance.js';
import { TUNING } from '../config/tuning.js';
import {
    CAMP_W, CAMP_H, CAMP_TILE, createCampMap, validateCampLayout,
    isCampWalkable, moveCampCircle, nearestCampStation, campStationAtPoint,
    campSpawnPoint, campSnapshot,
} from '../game/camp.js';

function legacyProfile() {
    const rng = createRng(20261118);
    const profile = createProfile('sorceress');
    profile.version = 4;
    delete profile.quest;
    profile.maxDepth = 7;
    profile.selectedDepth = 3;
    profile.gold = 3210;
    profile.level = 9;
    profile.inventory = [
        createEquipment(rng, 1, 'normal', 'staff0'),
        createEquipment(rng, 3, 'magic', 'helm0'),
    ];
    profile.stash = [createEquipment(rng, 2, 'normal', 'boots0')];
    return profile;
}

function factOf(state, type, payload, origin = QUEST_FACT_ORIGINS.COMBAT) {
    state.facts.seq++;
    return {
        v: 1,
        type,
        runId: 'regression-run',
        depth: 1,
        seq: state.facts.seq,
        tMs: 0,
        origin,
        payload: boundFactPayload(payload),
    };
}

function runFact(run, type, payload, origin = QUEST_FACT_ORIGINS.COMBAT) {
    run.quests.facts.seq++;
    return {
        v: 1,
        type,
        runId: run.runId,
        depth: run.depth,
        seq: run.quests.facts.seq,
        tMs: 0,
        origin,
        payload: boundFactPayload(payload),
    };
}

/** 奖励账本测试用 host：只在内存档案上走现有金币/堆叠/药水/背包语义。 */
function fakeHost(profile, options = {}) {
    const state = {
        failedSave: options.failSave === true,
        inventoryFull: options.inventoryFull === true,
        potionsFull: options.potionsFull === true,
        saves: 0,
        queued: 0,
    };
    return {
        profile,
        state,
        addQuestMaterial(item) {
            const key = materialKey(item);
            if (!key) return { ok: false, reason: 'material_invalid' };
            profile.stackInventory[key] = (profile.stackInventory[key] || 0) + (Number(item.stack) || 1);
            return { ok: true, materialKey: key };
        },
        addQuestPotion(kind, count) {
            const key = kind === 'mp' ? 'mp' : 'hp';
            const current = Number(profile.potions[key]) || 0;
            if (state.potionsFull || current + count > TUNING.economy.maxPotions) {
                return { ok: false, reason: 'potions_full' };
            }
            profile.potions[key] = current + count;
            return { ok: true };
        },
        addQuestItem(item) {
            if (state.inventoryFull) return { ok: false, reason: '背包已满' };
            profile.inventory.push(item);
            return { ok: true };
        },
        queueSave() {
            state.queued++;
        },
        flushSave() {
            state.saves++;
            return state.failedSave
                ? { ok: false, reason: 'storage_unavailable' }
                : { ok: true, reason: '' };
        },
    };
}

/** S03 第一层真实主线/支线夹具：对象、targetUid 与控制器全部走正式入口。 */
function floorRun(runId, seed = 424242, options = {}) {
    const depth = options.depth || 1;
    const profile = options.profile || createProfile('sorceress');
    if (profile.tutorial) profile.tutorial = null;
    const run = {
        depth,
        runId,
        clockMs: 0,
        questRng: createRng(hashString(`${seed}|quest|v1`)),
        player: { x: 0, y: 0, hp: 100, dead: false },
        interactables: [],
        quests: createRunQuestState({ runId, depth }),
    };
    const prefix = `${runId}:main:d${depth}`;
    const uids = [`${prefix}:brazier:A`, `${prefix}:brazier:B`, `${prefix}:fragment`];
    addInteractable(run, {
        uid: uids[0], kind: QUEST_MAIN_D1.brazierKind, role: QUEST_OBJECT_ROLES.MAIN,
        ownerQuestUid: prefix, x: 90, y: 0, radius: QUEST_MAIN_D1.brazierRadius,
        available: false, stepKey: QUEST_MAIN_D1.brazierStepKey,
    });
    addInteractable(run, {
        uid: uids[1], kind: QUEST_MAIN_D1.brazierKind, role: QUEST_OBJECT_ROLES.MAIN,
        ownerQuestUid: prefix, x: 0, y: 90, radius: QUEST_MAIN_D1.brazierRadius,
        available: false, stepKey: QUEST_MAIN_D1.brazierStepKey,
    });
    addInteractable(run, {
        uid: uids[2], kind: QUEST_MAIN_D1.fragmentKind, role: QUEST_OBJECT_ROLES.MAIN,
        ownerQuestUid: prefix, x: 40, y: 40, radius: QUEST_MAIN_D1.fragmentRadius,
        available: false, stepKey: QUEST_MAIN_D1.fragmentStepKey,
    });
    const generated = beginFloorQuest(run, {
        profile,
        brazierUids: [uids[0], uids[1]],
        fragmentUid: uids[2],
        spawnedCount: options.spawnedCount ?? 5,
        tutorialActive: options.tutorialActive === true,
        // 既有 S03 回归使用固定“清剿令”场景；S05 八类生成在新增用例中覆盖。
        sideTemplates: options.sideTemplates || ['side_subjugation'],
    });
    return { run, generated, uids, profile };
}

function floorFact(run, type, payload, origin = QUEST_FACT_ORIGINS.ENVIRONMENT) {
    return runFact(run, type, payload, origin);
}

/** S05 章节夹具：按真实章节仪式数量创建主线对象，支线可显式指定或走真实生成。 */
function chapterRun(runId, seed, depth, options = {}) {
    const profile = options.profile || createProfile('sorceress');
    if (profile.tutorial) profile.tutorial = null;
    const run = {
        depth,
        runId,
        clockMs: 0,
        questRng: createRng(hashString(`${seed}|quest|v1`)),
        player: { x: 0, y: 0, hp: 100, dead: false },
        interactables: [],
        groundItems: [],
        map: { exit: { x: 0, y: 0 } },
        quests: createRunQuestState({ runId, depth }),
    };
    const ritual = ritualForDepth(depth) || { count: 2, objectKind: 'brazier', stepKey: 'brazier' };
    const prefix = `${runId}:main:d${depth}`;
    const uids = [];
    for (let i = 0; i < ritual.count; i++) {
        const uid = `${prefix}:ritual:${i}`;
        uids.push(uid);
        addInteractable(run, {
            uid, kind: ritual.objectKind, role: QUEST_OBJECT_ROLES.MAIN,
            ownerQuestUid: prefix, x: 80 + i * 40, y: 0, radius: 16,
            available: false, stepKey: ritual.stepKey,
        });
    }
    const fragmentUid = `${prefix}:fragment`;
    addInteractable(run, {
        uid: fragmentUid, kind: QUEST_MAIN_D1.fragmentKind, role: QUEST_OBJECT_ROLES.MAIN,
        ownerQuestUid: prefix, x: 40, y: 40, radius: 18, available: false,
        stepKey: QUEST_MAIN_D1.fragmentStepKey,
    });
    const summary = options.monsterSummary || {};
    const generated = beginFloorQuest(run, {
        profile,
        ritualUids: uids,
        fragmentUid,
        spawnedCount: options.spawnedCount ?? summary.total ?? 6,
        monsterSummary: {
            total: options.spawnedCount ?? summary.total ?? 6,
            byKey: summary.byKey || { skeleton: options.spawnedCount ?? 6 },
            byRank: summary.byRank || { normal: options.spawnedCount ?? 6 },
            names: summary.names || { skeleton: '骷髅战士' },
            eliteCount: summary.eliteCount || 0,
            championCount: summary.championCount || 0,
            affixes: summary.affixes || {},
        },
        roomSummary: options.roomSummary || {
            reachable: 6, reachableNonBoss: 5, total: 8,
        },
        tutorialActive: options.tutorialActive === true,
        sideTemplates: options.sideTemplates,
        host: options.host || fakeHost(profile),
    });
    return { run, profile, uids, fragmentUid, generated, main: findMainTarget(run) };
}

/** S07.1 领域夹具：按任务 placements 放置真实 side 交互对象，再激活可用性。 */
function placeSideTargetObjects(run, target) {
    for (const placement of target?.placements || []) {
        addInteractable(run, {
            uid: placement.uid,
            kind: placement.kind || 'side_object',
            role: QUEST_OBJECT_ROLES.SIDE,
            ownerQuestUid: target.uid,
            x: 120 + (placement.index || 0) * 30,
            y: 30,
            radius: 16,
            available: false,
            stepKey: placement.stepKey || 'side',
        });
    }
    syncQuestObjects(run);
}

function acceptAndPlace(run, target, profile, host) {
    const result = acceptSideQuest(run, target.uid, profile, host);
    placeSideTargetObjects(run, target);
    return result;
}

export function runQuestSystemsRegression() {
    let assertions = 0;
    let failures = 0;
    const failedCases = [];
    const seen = [];
    const check = (name, condition, detail = '') => {
        assertions++;
        seen.push(name);
        if (!condition) {
            failures++;
            failedCases.push(detail ? `${name}:${detail}` : name);
        }
    };

    // 1. 旧档无 quest：资产/maxDepth/教学保留，首通为空，quest 默认 v1。
    const legacy = sanitizeProfile(legacyProfile());
    check('legacy.profile', !!legacy);
    check('legacy.assets', legacy.gold === 3210 && legacy.level === 9
        && legacy.inventory.length === 2 && legacy.stash.length === 1, JSON.stringify({ gold: legacy.gold }));
    check('legacy.maxDepth', legacy.maxDepth === 7, String(legacy.maxDepth));
    check('legacy.quest.default', legacy.quest.version === 1 && legacy.quest.compat === 'current'
        && legacy.quest.firstClears.length === 0 && legacy.quest.pending.length === 0);
    check('legacy.tutorial', legacy.tutorial?.step === 'welcome');

    // 2. 幂等：连续清洗不改变 quest、maxDepth、资产。
    const twice = sanitizeProfile(legacy);
    check('sanitize.idempotent', JSON.stringify(legacy.quest) === JSON.stringify(twice.quest)
        && legacy.maxDepth === twice.maxDepth && legacy.gold === twice.gold
        && legacy.inventory.length === twice.inventory.length);

    // 3. 未来 quest 版本：不崩溃、不伪造凭据，并保持幂等。
    const futureRaw = legacyProfile();
    futureRaw.quest = { version: 2, firstClears: [3], receipts: ['main:d3'], compat: 'current' };
    const future = sanitizeProfile(futureRaw);
    const futureAgain = sanitizeQuestProfile(future.quest, { maxDepth: future.maxDepth });
    check('future.compat', future.quest.compat === 'future' && future.quest.firstClears.length === 0
        && future.quest.receipts.length === 0 && futureAgain.compat === 'future');
    check('future.assets', future.gold === 3210 && future.level === 9 && future.inventory.length === 2);

    // 4. maxDepth 只补足首通解锁，不降低、不越界。
    check('maxDepth.reconcile', reconcileMaxDepth(3, [7]) === 8
        && reconcileMaxDepth(9, []) === 9
        && reconcileMaxDepth(500, []) === TUNING.monster.maxDepth);

    // 5. 损坏 pending 只丢单项。
    const rng = createRng(99);
    const validItem = createEquipment(rng, 1, 'normal', 'ring0');
    const pendingQuest = sanitizeQuestProfile({
        version: 1,
        pending: [
            { id: 'bad-item', kind: 'item', item: null },
            { id: 'ok-item', kind: 'item', item: validItem, sourceKey: 'side:test', depth: 1 },
            { id: 'bad-choice', kind: 'choice', options: [] },
        ],
    }, { maxDepth: 7 });
    check('pending.drop_bad', pendingQuest.pending.length === 1
        && pendingQuest.pending[0].id === 'ok-item');

    // 6. 旧档教学已完成写入提示，且不重复。
    const tutorialRaw = legacyProfile();
    tutorialRaw.tutorial.step = 'done';
    tutorialRaw.tutorial.active = false;
    const tut = sanitizeProfile(tutorialRaw);
    const tutAgain = sanitizeProfile(tut);
    check('tutorial.hint', tut.quest.seenHints.includes(TUTORIAL_END_HINT)
        && tutAgain.quest.seenHints.filter((hint) => hint === TUTORIAL_END_HINT).length === 1);

    // 7. run 骨架与 legacy 模式（第 10 层起为 legacy）。
    const state = createRunQuestState({ runId: 'regression-run', depth: 10 });
    check('run.skeleton', state.version === 1 && state.mode === QUEST_MODE.LEGACY
        && state.facts.seq === 0 && state.facts.processed === 0
        && Array.isArray(state.targets) && Array.isArray(state.buffs)
        && state.counters.monstersKilled === 0);

    const controller = new QuestController();
    const run = { depth: 1, runId: 'regression-run' };
    controller.beginRun(run);

    // 8. 同一实体两次只计一次。
    const first = controller.consumeFact(run, factOf(run.quests, QUEST_FACT_TYPES.MONSTER_KILLED,
        { monsterId: 'm1', key: 'skeleton', rank: 'normal' }));
    const second = controller.consumeFact(run, factOf(run.quests, QUEST_FACT_TYPES.MONSTER_KILLED,
        { monsterId: 'm1', key: 'skeleton', rank: 'normal' }));
    check('fact.dedupe', first.accepted === true && second.accepted === false
        && second.reason === 'duplicate_entity' && run.quests.counters.monstersKilled === 1
        && run.quests.facts.duplicates === 1);

    // 9. 教学来源不计数。
    const tutorialFact = controller.consumeFact(run, factOf(run.quests, QUEST_FACT_TYPES.MONSTER_KILLED,
        { monsterId: 'm2', tutorial: true }, QUEST_FACT_ORIGINS.TUTORIAL));
    check('fact.tutorial', tutorialFact.accepted === false
        && tutorialFact.reason === 'tutorial_source' && run.quests.counters.monstersKilled === 1);
    const tutorialItem = controller.consumeFact(run, factOf(run.quests, QUEST_FACT_TYPES.ITEM_PICKED,
        { itemId: 'tutorial-item', tutorial: true }, QUEST_FACT_ORIGINS.TUTORIAL));
    check('fact.tutorial_item', tutorialItem.accepted === false
        && tutorialItem.reason === 'tutorial_source' && run.quests.counters.itemsPicked === 0);

    // 10. 奖励/服务物品不计入拾取。
    const rewardPick = controller.consumeFact(run, factOf(run.quests, QUEST_FACT_TYPES.ITEM_PICKED,
        { itemId: 'i1' }, QUEST_FACT_ORIGINS.REWARD));
    const servicePick = controller.consumeFact(run, factOf(run.quests, QUEST_FACT_TYPES.ITEM_PICKED,
        { itemId: 'i2', origin: 'service' }, QUEST_FACT_ORIGINS.COMBAT));
    check('fact.non_loot', rewardPick.accepted === false && servicePick.accepted === false
        && run.quests.counters.itemsPicked === 0);

    // 11. 死亡只计一次；升级按到达等级去重。
    controller.consumeFact(run, factOf(run.quests, QUEST_FACT_TYPES.PLAYER_DIED, { depth: 1 }));
    controller.consumeFact(run, factOf(run.quests, QUEST_FACT_TYPES.PLAYER_DIED, { depth: 1 }));
    check('fact.death', run.quests.counters.playerDeaths === 1);
    controller.consumeFact(run, factOf(run.quests, QUEST_FACT_TYPES.PLAYER_LEVELED, { from: 1, to: 2, levels: 1 }));
    controller.consumeFact(run, factOf(run.quests, QUEST_FACT_TYPES.PLAYER_LEVELED, { from: 1, to: 2, levels: 1 }));
    controller.consumeFact(run, factOf(run.quests, QUEST_FACT_TYPES.PLAYER_LEVELED, { from: 2, to: 4, levels: 2 }));
    check('fact.level', run.quests.counters.playerLevelUps === 2
        && run.quests.counters.levelsGained === 3);

    // 12. seq 水位拒绝过期事实。
    const stale = {
        v: 1, type: QUEST_FACT_TYPES.BOSS_KILLED, runId: 'regression-run', depth: 1,
        seq: 1, tMs: 0, origin: QUEST_FACT_ORIGINS.COMBAT, payload: { bossId: 'b1' },
    };
    const staleResult = controller.consumeFact(run, stale);
    check('fact.stale_seq', staleResult.accepted === false && staleResult.reason === 'stale_seq');

    // 13. 实体集合达到上限后停止新增计数。
    const bounded = createRunQuestState({ runId: 'bounded', depth: 1 });
    bounded.facts.keyCount = QUEST_LIMITS.entityKeyLimit;
    const boundedRun = { depth: 1, runId: 'bounded', quests: bounded };
    const overflow = controller.consumeFact(boundedRun, factOf(bounded, QUEST_FACT_TYPES.MONSTER_KILLED,
        { monsterId: 'overflow' }));
    check('fact.bound', overflow.accepted === false && overflow.reason === 'dedupe_overflow'
        && bounded.facts.overflow === true && bounded.counters.monstersKilled === 0);

    // 14. 载荷裁剪不携带完整对象。
    const boundedPayload = boundFactPayload({
        monsterId: 'm1', tags: ['undead', { deep: true }], nested: { hp: 10 }, count: 2,
    });
    check('fact.payload_bounded', boundedPayload.monsterId === 'm1'
        && boundedPayload.tags.length === 1 && !('nested' in boundedPayload)
        && boundedPayload.count === 2);

    // 15. questRng 与 run.rng 互不影响、可复现。
    const seed = 123456;
    const runA = createRng(seed);
    const runB = createRng(seed);
    const questRng = createRng(hashString(`${seed}|quest|v1`));
    for (let i = 0; i < 8; i++) questRng.next();
    let independent = true;
    for (let i = 0; i < 10; i++) if (runA.next() !== runB.next()) independent = false;
    const questReplay = createRng(hashString(`${seed}|quest|v1`));
    check('random.independent', independent);
    check('random.deterministic', createRng(hashString(`${seed}|quest|v1`)).next() === questReplay.next());

    // 16. 交互对象契约：字段规范化与 uid 去重。
    const irun = {
        depth: 1, runId: 'interact-run', clockMs: 0,
        player: { x: 0, y: 0, hp: 100, dead: false },
        interactables: [],
        quests: createRunQuestState({ runId: 'interact-run', depth: 1 }),
    };
    const mainNear = addInteractable(irun, {
        uid: 'run:main:near', kind: 'echo_stone', role: QUEST_OBJECT_ROLES.MAIN,
        x: 90, y: 0, radius: 16, available: true, channelMs: 0, stepKey: 'main-1',
    });
    addInteractable(irun, {
        uid: 'run:side:near', kind: 'brazier', role: QUEST_OBJECT_ROLES.SIDE,
        x: 20, y: 0, radius: 16, available: true, stepKey: 'side-1',
    });
    const duplicateObject = addInteractable(irun, {
        uid: 'run:main:near', kind: 'echo_stone', role: 'main', x: 0, y: 0,
    });
    check('interact.contract', mainNear.ok && irun.interactables.length === 2
        && mainNear.target.uid === 'run:main:near'
        && mainNear.target.role === QUEST_OBJECT_ROLES.MAIN
        && mainNear.target.state === 'idle' && mainNear.target.available === true
        && mainNear.target.channelMs === 0
        && duplicateObject.ok === false && duplicateObject.reason === 'duplicate_uid');

    // 17. 距离 110+半径、视线豁免、主线优先于更近的支线。
    addInteractable(irun, {
        uid: 'run:main:far', kind: 'echo_stone', role: 'main',
        x: 200, y: 0, radius: 16, available: true,
    });
    const visible = objectInteractCandidates(irun, irun.player, {
        radius: QUEST_INTERACT.radius, canSee: () => true,
    });
    const ranked = rankInteractCandidates(visible);
    check('interact.distance', !visible.some((c) => c.target.uid === 'run:main:far')
        && visible.length === 2);
    check('interact.priority', ranked[0]?.target?.uid === 'run:main:near'
        && ranked[1]?.target?.uid === 'run:side:near');
    const blocked = objectInteractCandidates(irun, irun.player, {
        radius: QUEST_INTERACT.radius, canSee: () => false,
    });
    check('interact.los', blocked.length === 0);
    irun.interactables.find((t) => t.uid === 'run:side:near').ignoreLos = true;
    const exempt = objectInteractCandidates(irun, irun.player, {
        radius: QUEST_INTERACT.radius, canSee: () => false,
    });
    check('interact.los_exempt', exempt.length === 1 && exempt[0].target.uid === 'run:side:near');

    // 18. 同优先级按距离、再按 targetUid 稳定排序。
    const ties = rankInteractCandidates([
        { type: 'object', priority: 30, distance: 50, key: 'b' },
        { type: 'object', priority: 30, distance: 50, key: 'a' },
        { type: 'object', priority: 30, distance: 20, key: 'c' },
        { type: 'object', priority: 20, distance: 10, key: 'd' },
    ]);
    check('interact.stable_sort', ties.map((c) => c.key).join(',') === 'c,a,b,d');

    // 19. 提交：不可用、首次成功、重复已完成。
    const gate = addInteractable(irun, {
        uid: 'run:main:gate', kind: 'echo_stone', role: 'main',
        x: 30, y: 0, radius: 16, available: false,
    });
    check('interact.unavailable', commitInteractable(irun, 'run:main:gate', 0).reason === 'unavailable');
    gate.target.available = true;
    const firstCommit = commitInteractable(irun, 'run:main:gate', 0, { cooldownMs: 300 });
    const duplicateCommit = commitInteractable(irun, 'run:main:gate', 0, { cooldownMs: 300 });
    check('interact.commit_once', firstCommit.ok === true && firstCommit.committed === true
        && duplicateCommit.reason === 'already_done'
        && gate.target.state === 'done' && gate.target.committed === true);

    // 20. 事实去重：runId+targetUid+stepKey 只计一次。
    const beforeInteractions = irun.quests.counters.interactionsCommitted;
    const interactFact = (targetUid, stepKey) => factOf(irun.quests, QUEST_FACT_TYPES.INTERACT_COMMITTED,
        { targetUid, stepKey, role: 'main', kind: 'echo_stone' }, QUEST_FACT_ORIGINS.ENVIRONMENT);
    const firstFact = controller.consumeFact(irun, interactFact('run:main:gate', 'main-1'));
    const duplicateFact = controller.consumeFact(irun, interactFact('run:main:gate', 'main-1'));
    check('interact.fact_dedupe', firstFact.accepted === true && duplicateFact.accepted === false
        && duplicateFact.reason === 'duplicate_entity'
        && irun.quests.counters.interactionsCommitted === beforeInteractions + 1);

    // 21. 引导：开始 → 未到时 → 移动中断；重开 → 到时完成；面板阻塞。
    const channel = addInteractable(irun, {
        uid: 'run:main:channel', kind: 'echo_stone', role: 'main', x: 40, y: 0, radius: 16,
        available: true, channelMs: 1500, stepKey: 'channel-1',
    });
    const channelStart = commitInteractable(irun, 'run:main:channel', 100, { cooldownMs: 300 });
    irun.clockMs = 600;
    const pendingChannel = tickInteractChannels(irun, {});
    irun.player.x = 80;
    const movedCancel = cancelInteractChannels(irun, 'move');
    check('interact.channel_interrupt', channelStart.channeling === true
        && pendingChannel.length === 0 && movedCancel === 1 && channel.target.state === 'idle');
    irun.player.x = 0;
    irun.clockMs = 2000;
    const restart = commitInteractable(irun, 'run:main:channel', irun.clockMs, { cooldownMs: 300 });
    irun.clockMs = 3600;
    const channelDone = tickInteractChannels(irun, {});
    check('interact.channel_done', restart.channeling === true && channelDone.length === 1
        && channelDone[0].targetUid === 'run:main:channel' && channel.target.state === 'done');
    const blockedTick = addInteractable(irun, {
        uid: 'run:main:blocked', kind: 'echo_stone', role: 'main', x: 40, y: 0, radius: 16,
        available: true, channelMs: 1000, stepKey: 'blocked-1',
    });
    commitInteractable(irun, 'run:main:blocked', irun.clockMs, { cooldownMs: 300 });
    irun.clockMs += 2000;
    const blockedDone = tickInteractChannels(irun, { blocked: true });
    check('interact.channel_panel', blockedDone.length === 0 && blockedTick.target.state === 'idle');

    // 22. 只读投影字段有界；对象随 run 结束清理且不在地面物中。
    const countBeforeEnd = irun.interactables.length;
    const snapshotRows = interactableSnapshot(irun, irun.player);
    controller.onRunEnd(irun, 'leave');
    check('interact.lifecycle', snapshotRows.length === countBeforeEnd
        && snapshotRows.every((row) => typeof row.uid === 'string' && Number.isFinite(row.x))
        && irun.interactables.length === 0 && irun.quests.ended === true
        && !('interactables' in (irun.groundItems || {})));

    // 23. 覆盖表：第 1～9 层 full，第 10 层起 legacy；legacy 不生成任务。
    check('coverage.mode', questModeForDepth(1) === QUEST_MODE.FULL
        && questModeForDepth(6) === QUEST_MODE.FULL
        && questModeForDepth(9) === QUEST_MODE.FULL
        && questModeForDepth(10) === QUEST_MODE.LEGACY
        && isCoveredDepth(1) === true && isCoveredDepth(6) === true
        && isCoveredDepth(9) === true && isCoveredDepth(10) === false);
    const legacyRun = floorRun('floor-legacy', 9005, { depth: 10 });
    check('coverage.legacy_empty', legacyRun.generated === null
        && legacyRun.run.quests.targets.length === 0
        && legacyRun.run.quests.mode === QUEST_MODE.LEGACY);

    // 24. 生成：主线 2 火盆 + Boss + 残片末步，自动接取轻量支线。
    const f1 = floorRun('floor-a', 9001, { spawnedCount: 5, tutorialActive: true });
    const f1Main = findMainTarget(f1.run);
    const f1Side = findSideTarget(f1.run);
    check('floor.generate', !!f1Main && !!f1Side
        && f1Main.kind === QUEST_TARGET_KINDS.MAIN && f1Main.state === 'accepted'
        && f1Main.active === false && f1.run.quests.mainActive === false
        && f1Main.steps.filter((step) => step.group === 'ritual').length === 2
        && f1Main.steps.find((step) => step.key === 'final')?.targetUid === f1.uids[2]
        && f1Side.state === 'accepted' && f1Side.autoAccepted === true
        && f1Side.steps[0].required === 5
        && f1Side.receiptKey === sideReceiptKey(1, QUEST_SIDE_D1.template),
    JSON.stringify(targetSnapshot(f1.run)));

    // 25. 教学期间：主线对象不可交互，Boss 事实不推进正式目标。
    const f1Objects = interactableSnapshot(f1.run);
    const f1Controller = new QuestController(fakeHost(f1.profile));
    f1Controller.consumeFact(f1.run, floorFact(
        f1.run, QUEST_FACT_TYPES.BOSS_KILLED, { bossId: 'boss-early', bossKey: 'azrael' }, QUEST_FACT_ORIGINS.COMBAT));
    const f1BossStep = f1Main.steps.find((step) => step.key === 'boss');
    check('floor.tutorial_gate', f1Objects.every((row) => row.available === false)
        && f1BossStep.progress === 0);

    // 26. 教学结束激活：两座火盆可交互，残片仍锁定。
    const activated = activateMainQuest(f1.run);
    const afterActivate = interactableSnapshot(f1.run);
    const fragRow = afterActivate.find((row) => row.uid === f1.uids[2]);
    check('floor.activate', activated.ok === true && f1.run.quests.mainActive === true
        && afterActivate.filter((row) => row.kind === QUEST_MAIN_D1.brazierKind && row.available).length === 2
        && !!fragRow && fragRow.available === false);

    // 27. 先仪式后 Boss：火盆各计一次，Boss 后残片才可用，最终交互完成主线。
    const f1GoldBefore = f1.profile.gold;
    f1Controller.consumeFact(f1.run, floorFact(f1.run, QUEST_FACT_TYPES.INTERACT_COMMITTED,
        { targetUid: f1.uids[0], stepKey: QUEST_MAIN_D1.brazierStepKey }));
    f1Controller.consumeFact(f1.run, floorFact(f1.run, QUEST_FACT_TYPES.INTERACT_COMMITTED,
        { targetUid: f1.uids[0], stepKey: QUEST_MAIN_D1.brazierStepKey }));
    const afterA = floorQuestSnapshot(f1.run, f1.profile);
    check('floor.brazier_once', afterA.main.steps[0].progress === 1
        && afterA.main.steps[0].required === 2);
    f1Controller.consumeFact(f1.run, floorFact(f1.run, QUEST_FACT_TYPES.INTERACT_COMMITTED,
        { targetUid: f1.uids[1], stepKey: QUEST_MAIN_D1.brazierStepKey }));
    const beforeBoss = floorQuestSnapshot(f1.run, f1.profile);
    const fragBeforeBoss = interactableSnapshot(f1.run).find((row) => row.uid === f1.uids[2]);
    f1Controller.consumeFact(f1.run, floorFact(f1.run, QUEST_FACT_TYPES.BOSS_KILLED,
        { bossId: 'boss-1', bossKey: 'azrael' }, QUEST_FACT_ORIGINS.COMBAT));
    const fragAfterBoss = interactableSnapshot(f1.run).find((row) => row.uid === f1.uids[2]);
    const finalFact = f1Controller.consumeFact(f1.run, floorFact(f1.run, QUEST_FACT_TYPES.INTERACT_COMMITTED,
        { targetUid: f1.uids[2], stepKey: QUEST_MAIN_D1.fragmentStepKey }));
    check('floor.ritual_then_boss', beforeBoss.main.steps[0].done === true
        && beforeBoss.main.steps[1].done === false
        && fragBeforeBoss.available === false
        && fragAfterBoss.available === true
        && finalFact.accepted === true && f1Main.state === 'completed'
        && f1.run.quests.counters.targetsCompleted >= 1);
    check('floor.main_reward_separate', f1.profile.gold === f1GoldBefore
        && !f1.profile.quest.receipts.includes(mainReceiptKey(1)));
    const mainReward = commitMainReward(f1.run, f1.profile, f1Controller.host);
    const mainGold = f1.profile.gold;
    const mainAgain = commitMainReward(f1.run, f1.profile, f1Controller.host);
    check('floor.main_reward_once', mainReward.granted === true
        && mainReward.receiptKey === mainReceiptKey(1)
        && mainReward.applied.gold === 110
        && f1.profile.quest.receipts.filter((key) => key === mainReceiptKey(1)).length === 1
        && mainAgain.granted === false && f1.profile.gold === mainGold);

    // 28. 先 Boss 后仪式：门/残片保持锁定，补火盆后才可完成。
    const f2 = floorRun('floor-b', 9002, { spawnedCount: 3 });
    activateMainQuest(f2.run);
    const f2Controller = new QuestController();
    f2Controller.consumeFact(f2.run, floorFact(f2.run, QUEST_FACT_TYPES.BOSS_KILLED,
        { bossId: 'boss-first', bossKey: 'azrael' }, QUEST_FACT_ORIGINS.COMBAT));
    const f2FragLocked = interactableSnapshot(f2.run).find((row) => row.uid === f2.uids[2]);
    f2Controller.consumeFact(f2.run, floorFact(f2.run, QUEST_FACT_TYPES.INTERACT_COMMITTED,
        { targetUid: f2.uids[2], stepKey: QUEST_MAIN_D1.fragmentStepKey }));
    const f2AfterEarlyFinal = floorQuestSnapshot(f2.run, f2.profile);
    f2Controller.consumeFact(f2.run, floorFact(f2.run, QUEST_FACT_TYPES.INTERACT_COMMITTED,
        { targetUid: f2.uids[0], stepKey: QUEST_MAIN_D1.brazierStepKey }));
    f2Controller.consumeFact(f2.run, floorFact(f2.run, QUEST_FACT_TYPES.INTERACT_COMMITTED,
        { targetUid: f2.uids[1], stepKey: QUEST_MAIN_D1.brazierStepKey }));
    const f2FragReady = interactableSnapshot(f2.run).find((row) => row.uid === f2.uids[2]);
    f2Controller.consumeFact(f2.run, floorFact(f2.run, QUEST_FACT_TYPES.INTERACT_COMMITTED,
        { targetUid: f2.uids[2], stepKey: QUEST_MAIN_D1.fragmentStepKey }));
    check('floor.boss_then_ritual', f2FragLocked.available === false
        && f2AfterEarlyFinal.main.steps[2].progress === 0
        && f2FragReady.available === true
        && findMainTarget(f2.run).state === 'completed');

    // 29. 支线：自动接取、按真实数量下调、完成一次发奖、重进不补发。
    const f3 = floorRun('floor-side', 9003, { spawnedCount: 8 });
    activateMainQuest(f3.run);
    const f3Controller = new QuestController(fakeHost(f3.profile));
    const f3Side = findSideTarget(f3.run);
    const f3GoldBefore = f3.profile.gold;
    const f3PotionBefore = f3.profile.potions.hp;
    for (let i = 0; i < 7; i++) {
        f3Controller.consumeFact(f3.run, floorFact(f3.run, QUEST_FACT_TYPES.MONSTER_KILLED,
            { monsterId: `side-kill-${i}`, rank: 'normal' }, QUEST_FACT_ORIGINS.COMBAT));
    }
    const f3NotDone = f3Side.state;
    f3Controller.consumeFact(f3.run, floorFact(f3.run, QUEST_FACT_TYPES.MONSTER_KILLED,
        { monsterId: 'side-kill-7', rank: 'normal' }, QUEST_FACT_ORIGINS.COMBAT));
    const f3Receipt = sideReceiptKey(1, QUEST_SIDE_D1.template);
    const f3GoldAfter = f3.profile.gold;
    const f3PotionsAfter = f3.profile.potions.hp;
    f3Controller.consumeFact(f3.run, floorFact(f3.run, QUEST_FACT_TYPES.MONSTER_KILLED,
        { monsterId: 'side-kill-extra', rank: 'normal' }, QUEST_FACT_ORIGINS.COMBAT));
    check('side.complete_once', f3NotDone === 'accepted'
        && f3Side.state === 'completed' && f3Side.rewardState === 'granted'
        && f3GoldAfter === f3GoldBefore + 100
        && f3PotionsAfter === f3PotionBefore + 1
        && f3.profile.quest.receipts.filter((key) => key === f3Receipt).length === 1
        && f3.profile.gold === f3GoldAfter
        && f3.profile.potions.hp === f3PotionsAfter);
    const f3Replay = floorRun('floor-side-2', 9003, { spawnedCount: 8, profile: f3.profile });
    check('side.reenter_view', findSideTarget(f3Replay.run).state === 'completed'
        && findSideTarget(f3Replay.run).rewardState === 'already_granted'
        && f3.profile.quest.receipts.filter((key) => key === f3Receipt).length === 1,
    JSON.stringify(targetSnapshot(f3Replay.run)));

    // 30. 满药水：支线药水进入待领取；满时领取失败，腾出后成功。
    const p2 = createProfile('sorceress');
    p2.tutorial = null;
    p2.potions.hp = TUNING.economy.maxPotions;
    const f4 = floorRun('floor-potion', 9004, { spawnedCount: 1, profile: p2 });
    activateMainQuest(f4.run);
    const h2 = fakeHost(p2, { potionsFull: true });
    const c2 = new QuestController(h2);
    c2.consumeFact(f4.run, floorFact(f4.run, QUEST_FACT_TYPES.MONSTER_KILLED,
        { monsterId: 'potion-kill-1' }, QUEST_FACT_ORIGINS.COMBAT));
    const p2Pending = p2.quest.pending.find((entry) => entry.kind === 'potion');
    check('pending.potion_created', !!p2Pending && p2Pending.potionKind === 'hp'
        && p2Pending.count === 1
        && p2.quest.receipts.includes(sideReceiptKey(1, QUEST_SIDE_D1.template)),
    JSON.stringify(p2.quest.pending));
    const p2Blocked = p2Pending ? claimPendingReward(p2, p2Pending.id, h2) : { ok: true };
    check('pending.potion_blocked', p2Blocked.ok === false
        && p2.quest.pending.some((entry) => entry.id === p2Pending?.id));
    p2.potions.hp = TUNING.economy.maxPotions - 1;
    h2.state.potionsFull = false;
    const p2Before = p2.potions.hp;
    const p2Claim = p2Pending ? claimPendingReward(p2, p2Pending.id, h2) : { ok: false };
    check('pending.potion_claim', p2Claim.ok === true
        && !p2.quest.pending.some((entry) => entry.id === p2Pending?.id)
        && p2.potions.hp === p2Before + 1);

    // 31. 满背包：装备奖励走通用账本进入待领取，格式仍受清洗保护。
    const p3 = createProfile('sorceress');
    p3.tutorial = null;
    const h3 = fakeHost(p3, { inventoryFull: true });
    const r3 = floorRun('floor-bag', 9003, { spawnedCount: 1, profile: p3 });
    const bagTarget = {
        uid: 'fixture:item', kind: QUEST_TARGET_KINDS.SIDE, template: 'ledger_item',
        state: 'accepted', receiptKey: sideReceiptKey(1, 'ledger_item'),
        rewardSpec: { gold: 0, item: createEquipment(createRng(11), 1, 'normal', 'ring0') },
        rewardState: 'pending', steps: [],
    };
    const bagCommit = commitTargetReward(r3.run, bagTarget, p3, h3);
    const p3Pending = p3.quest.pending.find((entry) => entry.kind === 'item');
    check('pending.item_created', !!p3Pending && !!p3Pending.item?.id && bagCommit.pendingCount === 1);
    const p3Blocked = p3Pending ? claimPendingReward(p3, p3Pending.id, h3) : { ok: true };
    check('pending.item_blocked', p3Blocked.ok === false
        && p3.quest.pending.some((entry) => entry.id === p3Pending?.id));
    h3.state.inventoryFull = false;
    const p3Claim = p3Pending ? claimPendingReward(p3, p3Pending.id, h3) : { ok: false };
    check('pending.item_claim', p3Claim.ok === true
        && !p3.quest.pending.some((entry) => entry.id === p3Pending?.id)
        && p3.inventory.length === 1);

    // 32. 保存失败：内存保留凭据并标 dirty；恢复后同一快照可保存。
    const p4 = createProfile('sorceress');
    p4.tutorial = null;
    const storedBefore = JSON.parse(JSON.stringify(p4));
    const r4 = floorRun('floor-save', 9004, { spawnedCount: 1, profile: p4 });
    const h4 = fakeHost(p4, { failSave: true });
    const saveTarget = {
        uid: 'fixture:save', kind: QUEST_TARGET_KINDS.SIDE, template: 'ledger_save',
        state: 'accepted', receiptKey: sideReceiptKey(1, 'ledger_save'),
        rewardSpec: { gold: 5 }, rewardState: 'pending', steps: [],
    };
    commitTargetReward(r4.run, saveTarget, p4, h4);
    check('save.failure_visible', p4.quest.receipts.includes(sideReceiptKey(1, 'ledger_save'))
        && p4.quest.saveState === 'dirty'
        && storedBefore.quest.receipts.length === 0
        && storedBefore.quest.pending.length === 0,
    JSON.stringify({ saveState: p4.quest.saveState, receipts: p4.quest.receipts }));
    h4.state.failedSave = false;
    const p4Resave = h4.flushSave(true);
    p4.quest.saveState = p4Resave.ok ? 'clean' : 'dirty';
    check('save.recoverable', p4Resave.ok === true && p4.quest.saveState === 'clean'
        && p4.quest.receipts.includes(sideReceiptKey(1, 'ledger_save')));

    // 33. 任务实例随 run 结束清理，奖励凭据已在 profile。
    const r4TargetsBeforeEnd = r4.run.quests.targets.length;
    new QuestController(h4).onRunEnd(r4.run, 'death');
    check('target.cleanup', r4TargetsBeforeEnd === 2 && r4.run.quests.targets.length === 0
        && r4.run.quests.ended === true && p4.quest.receipts.includes(sideReceiptKey(1, 'ledger_save')));

    // 34. 相同种子生成相同主线奖励与支线目标；questRng 不依赖 run.rng。
    const dRunA = floorRun('det-a', 777, { spawnedCount: 4 });
    const dRunB = floorRun('det-b', 777, { spawnedCount: 4 });
    const dA = findMainTarget(dRunA.run);
    const dB = findMainTarget(dRunB.run);
    check('reward.deterministic', dA.rewardSpec.gold === dB.rewardSpec.gold
        && dA.rewardSpec.material?.name === dB.rewardSpec.material?.name
        && findSideTarget(dRunA.run).steps[0].required === 4
        && findSideTarget(dRunB.run).steps[0].required === 4);

    // 35. 只读投影：主线步骤、支线进度、开门/首通来源分离。
    const snapshotF1 = floorQuestSnapshot(f1.run, f1.profile);
    check('floor.snapshot', snapshotF1.mode === QUEST_MODE.FULL
        && snapshotF1.main.complete === true && snapshotF1.main.steps.length === 3
        && snapshotF1.main.steps[0].progress === 2
        && snapshotF1.side.title === QUEST_SIDE_D1.title
        && snapshotF1.cleared === false && snapshotF1.exitActive === false);

    // 36. 重进同层：主线凭据存在时不重复发奖，也不需要清空任务视图。
    const replayMainRun = floorRun('floor-main-replay', 9001, { spawnedCount: 6, profile: f1.profile });
    const replayMain = findMainTarget(replayMainRun.run);
    const replayGoldBefore = f1.profile.gold;
    const replayReward = commitMainReward(replayMainRun.run, f1.profile, fakeHost(f1.profile));
    check('floor.main_reentry', replayMain.active === true
        && replayMain.rewardState === 'already_granted'
        && replayReward.granted === false
        && f1.profile.gold === replayGoldBefore);

    // 37. 药水/材料待领取记录清洗；无效项只丢自身。
    const pendingKinds = sanitizeQuestProfile({
        version: 1,
        pending: [
            { id: 'pot', kind: 'potion', potionKind: 'hp', count: 2, sourceKey: 'x', depth: 1 },
            { id: 'mat', kind: 'material', materialKey: 'rune:Tir', count: 1, depth: 1 },
            { id: 'bad-potion', kind: 'potion', potionKind: 'xx', count: 1 },
            { id: 'bad-item', kind: 'item', item: null },
        ],
    }, { maxDepth: 5 });
    check('pending.kinds_clean', pendingKinds.pending.length === 2
        && pendingKinds.pending[0].potionKind === 'hp'
        && pendingKinds.pending[0].count === 2
        && pendingKinds.pending[1].materialKey === 'rune:Tir');

    // 38. S04 营地：固定布局、全部站点可走且从出生点可达。
    const campMap = createCampMap();
    const campLayout = validateCampLayout(campMap);
    const expectedStations = ['campfire', 'gate', 'merchant', 'stash', 'forge', 'monument', 'ember'];
    check('camp.layout', campMap.width === CAMP_W && campMap.height === CAMP_H
        && campLayout.ok === true && campLayout.spawnOk === true
        && campLayout.stationCount === 7
        && expectedStations.every((id) => campLayout.stationIds.includes(id))
        && campLayout.blocked.length === 0 && campLayout.unreachable.length === 0,
    JSON.stringify(campLayout));
    check('camp.station.walkable', campMap.stations.every((station) => (
        isCampWalkable(campMap, station.x, station.y, 12)
    )));
    check('camp.spawn.points', isCampWalkable(campMap, campMap.spawn.x, campMap.spawn.y, 12)
        && isCampWalkable(campMap, campMap.gatePoint.x, campMap.gatePoint.y, 12)
        && Math.abs(campMap.gatePoint.y - campMap.spawn.y) > 64);

    // 39. 营地碰撞：边界阻挡、空地移动可用，不修改地牢 MAP 常量。
    const outsideX = CAMP_TILE / 2;
    const walkX = campMap.spawn.x + 24;
    const blockMove = moveCampCircle(campMap, campMap.spawn.x, campMap.spawn.y,
        -campMap.spawn.x - 200, 0, TUNING.camp.playerRadius);
    const freeMove = moveCampCircle(campMap, campMap.spawn.x, campMap.spawn.y, 12, 0, TUNING.camp.playerRadius);
    check('camp.collision', isCampWalkable(campMap, outsideX, CAMP_TILE, 12) === false
        && blockMove.blocked === true && blockMove.x === campMap.spawn.x
        && isCampWalkable(campMap, walkX, campMap.spawn.y, TUNING.camp.playerRadius) === true
        && freeMove.x > campMap.spawn.x);

    // 40. 站点定位：最近站点、世界点击命中，远距不误触发。
    const merchant = campMap.stations.find((station) => station.id === 'merchant');
    const nearMerchant = nearestCampStation(campMap, merchant.x + 40, merchant.y, TUNING.camp.interactRadius);
    const farAway = nearestCampStation(campMap, 4 * CAMP_TILE, 14 * CAMP_TILE, TUNING.camp.interactRadius);
    const tapped = campStationAtPoint(campMap, merchant.x, merchant.y);
    check('camp.station.lookup', nearMerchant?.station?.id === 'merchant'
        && farAway === null && tapped?.id === 'merchant');

    // 41. 只读投影与返回落点：来源不同但都落在可走格。
    const campView = campSnapshot(campMap, { x: campMap.spawn.x, y: campMap.spawn.y, radius: 13 });
    const gateSpawn = campSpawnPoint(campMap, 'gate');
    check('camp.snapshot', campView.layoutOk === true && campView.stationCount === 7
        && campView.player.walkable === true
        && (gateSpawn.x !== campMap.spawn.x || gateSpawn.y !== campMap.spawn.y));
    check('camp.constants', MAP_W === 66 && createCampMap().width === CAMP_W && CAMP_W !== MAP_W,
        `${MAP_W}/${CAMP_W}`);

    // 42. S05 章节：1～6 层固定主题/Boss/仪式/章末烬印，7～9 层由 S07.2 接续。
    const ch1 = chapterForDepth(1);
    const ch2 = chapterForDepth(3);
    const ch3 = chapterForDepth(5);
    const ch4 = chapterForDepth(7);
    const ch5 = chapterForDepth(9);
    check('s05.chapters', ch1?.id === 1 && ch2?.id === 2 && ch3?.id === 3
        && ch4?.id === 4 && ch5?.id === 5
        && ch1.bossKey === 'azrael' && ch2.bossKey === 'grove' && ch3.bossKey === 'charon'
        && ch4.bossKey === 'warden' && ch5.bossKey === 'echo_shadow'
        && ch1.sealKey === 'memory' && ch2.sealKey === 'life' && ch3.sealKey === 'price'
        && chapterHasSeal(ch1) && chapterHasSeal(ch2) && chapterHasSeal(ch3)
        && !chapterHasSeal(ch4) && !chapterHasSeal(ch5)
        && isChapterEndDepth(2) && isChapterEndDepth(4) && isChapterEndDepth(6)
        && isChapterEndDepth(8) && isChapterEndDepth(9) && !isChapterEndDepth(1)
        && bossKeyForDepth(6) === 'charon' && bossKeyForDepth(8) === 'warden'
        && bossKeyForDepth(9) === 'echo_shadow'
        && chapterForDepth(10) === null && bossKeyForDepth(10) === '',
    JSON.stringify({ ch1: ch1?.name, ch2: ch2?.name, ch3: ch3?.name, ch4: ch4?.name, ch5: ch5?.name }));
    check('s05.ritual', ritualForDepth(1)?.count === 2
        && ritualForDepth(3)?.count === 3
        && ritualForDepth(3)?.objectKind === 'corrupted_root'
        && ritualForDepth(5)?.objectKind === 'soul_lantern'
        && ritualForDepth(7)?.count === 3 && ritualForDepth(8)?.objectKind === 'seal_anchor'
        && ritualForDepth(9)?.objectKind === 'rift_spire');

    // 43. 八种支线模板互不复用同一目标类型。
    const templateIds = new Set(QUEST_SIDE_TEMPLATES.map((entry) => entry.id));
    const templateKeys = new Set(QUEST_SIDE_TEMPLATES.map((entry) => entry.template));
    const objectives = new Set(QUEST_SIDE_TEMPLATES.map((entry) => entry.objective));
    check('s05.templates', QUEST_SIDE_TEMPLATES.length === 16 && templateIds.size === 16
        && templateKeys.size === 16 && objectives.size === 16
        && QUEST_SIDE_TEMPLATES.every((entry) => entry.minDepth >= 1 && entry.minDepth <= 5)
        && sideTemplateById('SID06')?.family === 'collect'
        && sideTemplateById('SID10')?.dangerous === true
        && sideTemplateById('SID14')?.startOn === 'boss_engage');

    const s05HostProfile = createProfile('sorceress');
    s05HostProfile.tutorial = null;
    const s05Host = fakeHost(s05HostProfile);

    // 44. 真实生成：每层两项、首个轻量自动接取、同级不重复模板。
    const genRun = chapterRun('s05-generate', 2026, 3, {
        spawnedCount: 12,
        monsterSummary: {
            byKey: { skeleton: 8, spider: 4 },
            byRank: { normal: 9, elite: 2, champion: 1 },
            eliteCount: 2, championCount: 1,
            names: { skeleton: '骷髅战士', spider: '洞穴蛛' },
        },
    });
    const genSides = genRun.generated?.sides || [];
    check('s05.generate', genSides.length === 2
        && new Set(genSides.map((side) => side.templateId)).size === 2
        && genSides[0].lightweight === true
        && genSides[0].state === QUEST_SIDE_STATES.ACCEPTED
        && genSides[0].autoAccepted === true
        && genSides[1].state === QUEST_SIDE_STATES.OFFERED
        && genRun.run.quests.sideAccepted === 1,
    JSON.stringify(genSides.map((side) => [side.templateId, side.state])));

    // 45. 并行上限 2；第二项可接取，完成后奖励只发一次；放弃后可重接。
    const genHost = fakeHost(genRun.profile);
    const secondOffer = genSides.find((side) => side.state === QUEST_SIDE_STATES.OFFERED);
    const acceptSecond = secondOffer ? acceptSideQuest(genRun.run, secondOffer.uid, genRun.profile, genHost) : null;
    const acceptAgain = secondOffer ? acceptSideQuest(genRun.run, secondOffer.uid, genRun.profile, genHost) : null;
    const abandonFirst = genSides[0] ? abandonSideQuest(genRun.run, genSides[0].uid) : null;
    const reacceptFirst = genSides[0] ? acceptSideQuest(genRun.run, genSides[0].uid, genRun.profile, genHost) : null;
    check('s05.accept_parallel', acceptSecond?.ok === true && genRun.run.quests.sideAccepted === 2
        && acceptAgain?.ok === false && acceptAgain?.reason === 'already_accepted'
        && abandonFirst?.ok === true && abandonFirst.state === QUEST_SIDE_STATES.ABANDONED
        && reacceptFirst?.ok === true);

    // 46. 晚接回填：接取前的精英击杀被计入；放弃重接不重复发奖。
    const backRun = chapterRun('s05-backfill', 55, 3, {
        sideTemplates: ['side_elite_bounty'],
        monsterSummary: {
            byKey: { skeleton: 6 }, byRank: { normal: 4, elite: 2 },
            eliteCount: 2, championCount: 0,
        },
    });
    const backSide = findSideTarget(backRun.run);
    const backHost = fakeHost(backRun.profile);
    const backController = new QuestController(backHost);
    backController.consumeFact(backRun.run, floorFact(backRun.run, QUEST_FACT_TYPES.MONSTER_KILLED,
        { monsterId: 'elite-before', key: 'skeleton', rank: 'elite' }, QUEST_FACT_ORIGINS.COMBAT));
    const backWasOffered = backSide.state === QUEST_SIDE_STATES.OFFERED;
    const backProgressBefore = backSide.steps[0].progress;
    const backAccept = acceptSideQuest(backRun.run, backSide.uid, backRun.profile, backHost);
    const backProgressAfter = backSide.steps[0].progress;
    const backGold = backRun.profile.gold;
    backController.consumeFact(backRun.run, floorFact(backRun.run, QUEST_FACT_TYPES.MONSTER_KILLED,
        { monsterId: 'elite-after', key: 'skeleton', rank: 'elite' }, QUEST_FACT_ORIGINS.COMBAT));
    const backReceipt = sideReceiptKey(3, 'side_elite_bounty');
    const backRewardOnce = backRun.profile.quest.receipts.filter((key) => key === backReceipt).length;
    backController.consumeFact(backRun.run, floorFact(backRun.run, QUEST_FACT_TYPES.MONSTER_KILLED,
        { monsterId: 'elite-extra', key: 'skeleton', rank: 'elite' }, QUEST_FACT_ORIGINS.COMBAT));
    check('s05.backfill', backWasOffered
        && backProgressBefore === 0 && backAccept.ok === true && backProgressAfter === 1
        && backSide.state === QUEST_SIDE_STATES.COMPLETED
        && backRun.profile.gold > backGold
        && backRewardOnce === 1
        && backRun.profile.quest.receipts.filter((key) => key === backReceipt).length === 1,
    JSON.stringify({ before: backProgressBefore, after: backProgressAfter, state: backSide.state }));

    // 47. SID07 全图探索：按进入房间统计，达到 60% 完成。
    const exploreRun = chapterRun('s05-explore', 77, 3, {
        sideTemplates: ['side_explore'],
        roomSummary: { reachable: 6, reachableNonBoss: 5, total: 8 },
    });
    const exploreSide = findSideTarget(exploreRun.run);
    const exploreController = new QuestController(fakeHost(exploreRun.profile));
    for (let i = 0; i < 3; i++) {
        exploreController.consumeFact(exploreRun.run, floorFact(exploreRun.run, QUEST_FACT_TYPES.ROOM_VISITED,
            { roomIndex: i, nonBoss: true }, QUEST_FACT_ORIGINS.ENVIRONMENT));
    }
    check('s05.explore', exploreSide.steps[0].required === 3
        && exploreSide.state === QUEST_SIDE_STATES.COMPLETED,
    JSON.stringify({ required: exploreSide.steps[0].required, state: exploreSide.state }));

    // 48. SID06 遗物回收：只计 questSource=SID06 的拾取。
    const relicRun = chapterRun('s05-relic', 88, 3, {
        sideTemplates: ['side_relics'],
        monsterSummary: {
            byKey: { skeleton: 5 }, byRank: { normal: 4, elite: 1 },
            eliteCount: 1, championCount: 0,
        },
    });
    const relicSide = findSideTarget(relicRun.run);
    const relicHost = fakeHost(relicRun.profile);
    acceptSideQuest(relicRun.run, relicSide.uid, relicRun.profile, relicHost);
    const relicController = new QuestController(relicHost);
    relicController.consumeFact(relicRun.run, floorFact(relicRun.run, QUEST_FACT_TYPES.ITEM_PICKED,
        { itemId: 'normal-loot', questSource: '' }, QUEST_FACT_ORIGINS.COMBAT));
    const relicAfterWrong = relicSide.steps[0].progress;
    for (let i = 0; i < 3; i++) {
        relicController.consumeFact(relicRun.run, floorFact(relicRun.run, QUEST_FACT_TYPES.ITEM_PICKED,
            { itemId: `relic-${i}`, questSource: 'SID06' }, QUEST_FACT_ORIGINS.COMBAT));
    }
    check('s05.relic', relicAfterWrong === 0 && relicSide.state === QUEST_SIDE_STATES.COMPLETED
        && relicRun.profile.quest.receipts.includes(sideReceiptKey(3, 'side_relics')));

    // 49. SID08 不灭之火：本层不死亡并完成主线，奖励只发一次。
    const unbroken = chapterRun('s05-unbroken', 99, 2, { sideTemplates: ['side_unbroken'] });
    const unbrokenSide = findSideTarget(unbroken.run);
    activateMainQuest(unbroken.run);
    const unbrokenController = new QuestController(fakeHost(unbroken.profile));
    for (const uid of unbroken.uids) {
        unbrokenController.consumeFact(unbroken.run, floorFact(unbroken.run, QUEST_FACT_TYPES.INTERACT_COMMITTED,
            { targetUid: uid, stepKey: ritualForDepth(2).stepKey }, QUEST_FACT_ORIGINS.ENVIRONMENT));
    }
    unbrokenController.consumeFact(unbroken.run, floorFact(unbroken.run, QUEST_FACT_TYPES.BOSS_KILLED,
        { bossId: 'boss-s05', bossKey: 'azrael' }, QUEST_FACT_ORIGINS.COMBAT));
    unbrokenController.consumeFact(unbroken.run, floorFact(unbroken.run, QUEST_FACT_TYPES.INTERACT_COMMITTED,
        { targetUid: unbroken.fragmentUid, stepKey: QUEST_MAIN_D1.fragmentStepKey }, QUEST_FACT_ORIGINS.ENVIRONMENT));
    const unbrokenReceipt = sideReceiptKey(2, 'side_unbroken');
    check('s05.unbroken', unbrokenSide.state === QUEST_SIDE_STATES.COMPLETED
        && unbroken.profile.quest.receipts.filter((key) => key === unbrokenReceipt).length === 1,
    JSON.stringify({ state: unbrokenSide.state }));

    // 50. 章末烬印：第 2 层首次通关发记忆之烬与章节奖励，重复提交不再发。
    const chapterGen = chapterRun('s05-chapter', 111, 2);
    const chapterHost = fakeHost(chapterGen.profile);
    const chapterGold = chapterGen.profile.gold;
    const chapterFirst = commitChapterReward(chapterGen.run, chapterGen.profile, chapterHost);
    const chapterItems = chapterGen.profile.inventory.length + chapterGen.profile.quest.pending.length;
    const chapterAgain = commitChapterReward(chapterGen.run, chapterGen.profile, chapterHost);
    check('s05.chapter_reward', chapterFirst.granted === true
        && chapterGen.profile.quest.fragments.memory === true
        && chapterGen.profile.quest.receipts.includes(chapterReceiptKey(1))
        && chapterGen.profile.quest.chapters['1']?.rewardClaimed === true
        && chapterItems >= 1
        && chapterAgain.granted === false
        && chapterGen.profile.gold === chapterGold
        && chapterGen.profile.quest.receipts.filter((key) => key === chapterReceiptKey(1)).length === 1,
    JSON.stringify({ first: chapterFirst, again: chapterAgain }));

    // 51. 失效替换：交付对象缺失 10 秒后免费替换为同层保底目标，不无限刷。
    const expireRun = chapterRun('s05-expire', 222, 2, {
        sideTemplates: ['side_altar'], spawnedCount: 5,
    });
    const expireSide = findSideTarget(expireRun.run);
    acceptSideQuest(expireRun.run, expireSide.uid, expireRun.profile, s05Host);
    const expireHost = { profile: expireRun.profile };
    tickSideQuests(expireRun.run, expireHost);
    expireRun.run.clockMs = 11000;
    const expireActions = tickSideQuests(expireRun.run, expireHost);
    const replaced = findSideTarget(expireRun.run);
    check('s05.expire_replace', expireActions.some((entry) => entry.action === 'replaced')
        && replaced?.state === QUEST_SIDE_STATES.ACCEPTED
        && replaced?.replacedOnce === true && expireSide.state === QUEST_SIDE_STATES.REPLACED,
    JSON.stringify(expireActions));

    // 52. 只读快照与 HUD 同源：章节、两项支线、接取/奖励状态均可读。
    const snapshotS05 = floorQuestSnapshot(genRun.run, genRun.profile);
    check('s05.snapshot', snapshotS05.chapter?.id === 2
        && snapshotS05.main?.steps?.length === 3
        && snapshotS05.sides?.length === 2
        && typeof snapshotS05.acceptedSides === 'number'
        && snapshotS05.seals?.memory === false,
    JSON.stringify({ chapter: snapshotS05.chapter, sides: snapshotS05.sides?.length }));

    // 53. S06 章节节点与三烬印槽：只读首通/章节/烬印，不新增状态。
    const s06Profile = createProfile('sorceress');
    s06Profile.tutorial = null;
    s06Profile.quest.fragments.memory = true;
    s06Profile.quest.firstClears = [1, 2];
    s06Profile.quest.chapters = { '1': { cleared: true, rewardClaimed: true, echoTaken: true } };
    const s06Timeline = chapterTimeline(s06Profile, 3);
    const s06Slots = sealSlots(s06Profile);
    check('s06.chapter_timeline', s06Timeline.nodes.length === 5
        && s06Timeline.nodes[0].cleared === true && s06Timeline.nodes[0].claimed === true
        && s06Timeline.nodes[0].sealOwned === true
        && s06Timeline.nodes[1].current === true && s06Timeline.nodes[2].current === false
        && s06Timeline.nodes[3].hasSeal === false && s06Timeline.nodes[4].hasSeal === false
        && s06Timeline.nodes[3].rewardDeferred === true
        && s06Timeline.currentId === 2,
    JSON.stringify(s06Timeline.nodes.map((node) => [node.id, node.cleared, node.current])));
    check('s06.seal_slots', s06Slots.length === 3
        && s06Slots.map((slot) => slot.key).join(',') === 'memory,life,price'
        && s06Slots[0].owned === true && s06Slots[1].owned === false && s06Slots[2].owned === false
        && s06Slots[2].depth === 6 && s06Slots[2].name === '代价之烬',
    JSON.stringify(s06Slots));

    // 54. 奖励预览只暴露展示字段；主线金币/材料、支线金币/药水各取真实 rewardSpec。
    const s06MainPreview = rewardPreview(dA.rewardSpec);
    const s06SidePreview = rewardPreview(findSideTarget(dRunA.run).rewardSpec);
    check('s06.reward_preview', s06MainPreview?.gold === 110
        && typeof s06MainPreview.material?.name === 'string' && s06MainPreview.material.name.length > 0
        && !('id' in s06MainPreview.material)
        && s06SidePreview?.gold === 100 && s06SidePreview.potion?.kind === 'hp'
        && s06SidePreview.material === null && s06SidePreview.item === null,
    JSON.stringify({ main: s06MainPreview, side: s06SidePreview }));

    // 55. 营地推荐的优先级：待领取 → 技能点 → 挂起远征 → 推进已解锁层。
    const recProfile = createProfile('sorceress');
    recProfile.tutorial = null;
    recProfile.quest.pending.push({
        id: 's06-pending', kind: 'potion', potionKind: 'hp', count: 1,
        sourceKey: 's06', depth: 1, createdAt: 0,
    });
    recProfile.skillPoints = 2;
    recProfile.maxDepth = 4;
    const recPending = recommendNext({ profile: recProfile, run: { depth: 3 }, area: 'camp' });
    recProfile.quest.pending = [];
    const recSkills = recommendNext({ profile: recProfile, run: { depth: 3 }, area: 'camp' });
    recProfile.skillPoints = 0;
    const recResume = recommendNext({ profile: recProfile, run: { depth: 3 }, area: 'camp' });
    const recAdvance = recommendNext({ profile: recProfile, run: null, area: 'camp' });
    check('s06.recommend_order', recPending.key === 'pending' && recPending.action === 'claim'
        && recSkills.key === 'skills' && recSkills.action === 'panel'
        // 单程远征：营地不再提供旧远征恢复，出发必为新远征。
        && recResume.key === 'new_expedition' && recResume.action === 'enter' && recResume.depth === 3
        && recAdvance.key === 'advance' && recAdvance.action === 'enter' && recAdvance.depth === 4,
    JSON.stringify({ recPending, recSkills, recResume, recAdvance }));

    // 56. 死亡页建议同样按待领取/技能点/直接回营排序。
    const deathPending = deathAdvice(recProfile);
    recProfile.quest.pending.push({
        id: 's06-death', kind: 'potion', potionKind: 'hp', count: 1,
        sourceKey: 's06', depth: 1, createdAt: 0,
    });
    const deathClaim = deathAdvice(recProfile);
    recProfile.quest.pending = [];
    recProfile.skillPoints = 1;
    const deathSkills = deathAdvice(recProfile);
    recProfile.skillPoints = 0;
    const deathCamp = deathAdvice(recProfile);
    check('s06.death_advice', deathPending.action === 'camp'
        && deathClaim.action === 'claim' && deathSkills.action === 'skills'
        && deathCamp.action === 'camp',
    JSON.stringify({ deathPending, deathClaim, deathSkills, deathCamp }));

    // 57. 余烬之声候选与去重：同一 key 只提示一次，教学/面板/Boss 战避让。
    const voiceRun = chapterRun('s06-voice', 303, 1, { spawnedCount: 4 }).run;
    const voiceProfile = createProfile('sorceress');
    voiceProfile.tutorial = null;
    const voiceList = voiceCandidates({ profile: voiceProfile, run: voiceRun });
    check('s06.voice_candidates', voiceList[0]?.key === QUEST_GUIDE_ENTRY.key
        && voiceList.some((hint) => hint.key === 'voice:chapter:1')
        && voiceList.some((hint) => hint.key === QUEST_GUIDE_FIRST_SIDE.key)
        && voiceList.length === 3,
    JSON.stringify(voiceList.map((hint) => hint.key)));
    voiceProfile.quest.seenHints.push(
        QUEST_GUIDE_ENTRY.key, QUEST_GUIDE_FIRST_SIDE.key, 'voice:chapter:1',
    );
    check('s06.voice_seen', voiceCandidates({ profile: voiceProfile, run: voiceRun }).length === 0);
    voiceProfile.quest.seenHints = [];
    voiceProfile.tutorial = { active: true, step: 'welcome' };
    const fakeState = { is: (name) => name === 'playing' };
    const s06World = { screen: 'playing', ui: { openPanel: '' } };
    check('s06.voice_tutorial', voiceBlockedReason({
        world: s06World, run: voiceRun, profile: voiceProfile, state: fakeState,
    }) === 'tutorial');
    voiceProfile.tutorial = null;
    s06World.ui.openPanel = 'quest';
    check('s06.voice_panel', voiceBlockedReason({
        world: s06World, run: voiceRun, profile: voiceProfile, state: fakeState,
    }) === 'panel_open');
    s06World.ui.openPanel = '';
    voiceRun.stats = { maxLife: 100 };
    voiceRun.player.hp = 100;
    voiceRun.boss = { dead: false, aggroed: true, x: voiceRun.player.x + 120, y: voiceRun.player.y };
    check('s06.voice_boss_guard', voiceBlockedReason({
        world: s06World, run: voiceRun, profile: voiceProfile, state: fakeState,
    }) === 'boss_fight');
    voiceRun.boss = null;
    voiceRun.player.hp = 20;
    check('s06.voice_low_life', voiceBlockedReason({
        world: s06World, run: voiceRun, profile: voiceProfile, state: fakeState,
    }) === 'low_life');
    voiceRun.player.hp = 100;
    check('s06.voice_ok', voiceBlockedReason({
        world: s06World, run: voiceRun, profile: voiceProfile, state: fakeState,
    }) === '');

    // 58. 待领取标签与回响录边界常量共用同一投影。
    check('s06.pending_label', pendingEntryLabel({ kind: 'potion', potionKind: 'hp', count: 2 }) === '治疗药水 ×2'
        && pendingEntryLabel({ kind: 'material', materialName: '提尔符文', count: 1 }) === '提尔符文 ×1'
        && pendingEntryLabel({ kind: 'item', itemName: '暗金剑' }) === '暗金剑'
        && pendingEntryLabel(null) === '奖励');
    check('s06.codex_constants', QUEST_CODEX.pages.length === 3
        && QUEST_CODEX.pages[2].id === 'history' && QUEST_CODEX.historyPageSize === 6
        && QUEST_GUIDE.rateLimitMs === 90000 && QUEST_GUIDE.queueLimit === 4);

    /* ---------------- S07.1：SID09～SID16、第三危险槽与失败规则 ---------------- */
    // 59. 第 4 层基础两项 + 显式危险目标：危险只进第三槽、手动接取、不自动接取。
    const dangerGen = chapterRun('s07-gen', 4104, 4, {
        sideTemplates: ['side_subjugation', 'side_cursed_chest'],
        spawnedCount: 8,
        monsterSummary: { byKey: { skeleton: 8 }, byRank: { normal: 8 } },
    });
    const dangerOffer = (dangerGen.run.quests.targets || [])
        .find((target) => target.kind === QUEST_TARGET_KINDS.SIDE && target.dangerous);
    check('s07.danger_offer', !!dangerOffer
        && dangerOffer.state === QUEST_SIDE_STATES.OFFERED
        && dangerOffer.autoAccepted === false
        && dangerOffer.slot === 1
        && dangerGen.generated?.sides?.length === 2,
    JSON.stringify({ state: dangerOffer?.state, slot: dangerOffer?.slot }));

    // 60. SID11 限时猎杀：接取后 90 秒内完成；超时只失败，不扣金币/不结束远征。
    const timedRun = chapterRun('s07-timed', 4204, 4, {
        sideTemplates: ['side_timed_hunt'], spawnedCount: 12,
        monsterSummary: { byKey: { skeleton: 12 }, byRank: { normal: 12 } },
    });
    const timedSide = findSideTarget(timedRun.run);
    const timedHost = fakeHost(timedRun.profile);
    const timedGold = timedRun.profile.gold;
    acceptAndPlace(timedRun.run, timedSide, timedRun.profile, timedHost);
    timedRun.run.clockMs = 89000;
    tickSideQuests(timedRun.run, timedHost);
    const timedBefore = timedSide.state;
    timedRun.run.clockMs = 91000;
    const timedActions = tickSideQuests(timedRun.run, timedHost);
    const timedSnap = floorQuestSnapshot(timedRun.run, timedRun.profile).sides
        .find((side) => side.templateId === 'SID11');
    const timedReceipt = sideReceiptKey(4, 'side_timed_hunt');
    check('s07.timeout', timedBefore === QUEST_SIDE_STATES.ACCEPTED
        && timedActions.some((entry) => entry.action === 'failed' && entry.reason === 'timeout')
        && timedSide.state === QUEST_SIDE_STATES.FAILED
        && timedSide.failureReason === 'timeout'
        && timedRun.run.quests.ended === false
        && timedRun.profile.gold === timedGold
        && !timedRun.profile.quest.receipts.includes(timedReceipt)
        && timedSnap?.failed === true && timedSnap?.timer?.remainingMs === 0,
    JSON.stringify({ actions: timedActions, state: timedSide.state, gold: timedRun.profile.gold }));

    // 61. SID10 诅咒宝箱：交互开箱后按 questSource 击杀 5 只守卫才完成。
    const chestRun = chapterRun('s07-chest', 4304, 4, {
        sideTemplates: ['side_cursed_chest'], spawnedCount: 8,
        monsterSummary: { byKey: { skeleton: 8 }, byRank: { normal: 8 } },
    });
    const chestSide = findSideTarget(chestRun.run);
    const chestHost = fakeHost(chestRun.profile);
    acceptAndPlace(chestRun.run, chestSide, chestRun.profile, chestHost);
    const chestController = new QuestController(chestHost);
    const chestUid = chestSide.steps[0].targetUids[0];
    chestController.consumeFact(chestRun.run, floorFact(chestRun.run, QUEST_FACT_TYPES.INTERACT_COMMITTED,
        { targetUid: chestUid, stepKey: 'side-cursed-chest' }, QUEST_FACT_ORIGINS.ENVIRONMENT));
    const chestStepDone = chestSide.steps[0].done === true;
    for (let i = 0; i < 4; i++) {
        chestController.consumeFact(chestRun.run, floorFact(chestRun.run, QUEST_FACT_TYPES.MONSTER_KILLED,
            { monsterId: `chest-${i}`, key: 'skeleton', rank: 'normal', questSource: 'SID10' }, QUEST_FACT_ORIGINS.COMBAT));
    }
    const chestNotYet = chestSide.state;
    chestController.consumeFact(chestRun.run, floorFact(chestRun.run, QUEST_FACT_TYPES.MONSTER_KILLED,
        { monsterId: 'chest-4', key: 'skeleton', rank: 'normal', questSource: 'SID10' }, QUEST_FACT_ORIGINS.COMBAT));
    check('s07.cursed_chest', chestStepDone === true && chestNotYet === QUEST_SIDE_STATES.ACCEPTED
        && chestSide.state === QUEST_SIDE_STATES.COMPLETED
        && chestRun.profile.quest.receipts.includes(sideReceiptKey(4, 'side_cursed_chest')),
    JSON.stringify({ step: chestStepDone, mid: chestNotYet, final: chestSide.state }));

    // 62. SID12 / SID16 多对象收集：真实对象逐一交互，3/3 完成。
    const totemRun = chapterRun('s07-totem', 4404, 4, {
        sideTemplates: ['side_totems'], spawnedCount: 8,
        monsterSummary: { byKey: { skeleton: 8 }, byRank: { normal: 8 } },
    });
    const totemSide = findSideTarget(totemRun.run);
    const totemHost = fakeHost(totemRun.profile);
    acceptAndPlace(totemRun.run, totemSide, totemRun.profile, totemHost);
    const totemController = new QuestController(totemHost);
    for (const uid of totemSide.steps[0].targetUids) {
        totemController.consumeFact(totemRun.run, floorFact(totemRun.run, QUEST_FACT_TYPES.INTERACT_COMMITTED,
            { targetUid: uid, stepKey: 'side-totem' }, QUEST_FACT_ORIGINS.ENVIRONMENT));
    }
    const caravanRun = chapterRun('s07-caravan', 4502, 2, {
        sideTemplates: ['side_caravan'], spawnedCount: 6,
        monsterSummary: { byKey: { skeleton: 6 }, byRank: { normal: 6 } },
    });
    const caravanSide = findSideTarget(caravanRun.run);
    const caravanHost = fakeHost(caravanRun.profile);
    acceptAndPlace(caravanRun.run, caravanSide, caravanRun.profile, caravanHost);
    const caravanController = new QuestController(caravanHost);
    for (const uid of caravanSide.steps[0].targetUids) {
        caravanController.consumeFact(caravanRun.run, floorFact(caravanRun.run, QUEST_FACT_TYPES.INTERACT_COMMITTED,
            { targetUid: uid, stepKey: 'side-caravan' }, QUEST_FACT_ORIGINS.ENVIRONMENT));
    }
    check('s07.multi_object', totemSide.state === QUEST_SIDE_STATES.COMPLETED
        && caravanSide.state === QUEST_SIDE_STATES.COMPLETED
        && totemRun.profile.quest.receipts.includes(sideReceiptKey(4, 'side_totems'))
        && caravanRun.profile.quest.receipts.includes(sideReceiptKey(2, 'side_caravan')),
    JSON.stringify({ totem: totemSide.state, caravan: caravanSide.state }));

    // 63. SID13 破祭：Boss 召唤 2 次援军前未完成则失败；先摧毁 2 座祭坛则完成。
    const breakRun = chapterRun('s07-break', 4605, 5, {
        sideTemplates: ['side_break_ritual'], spawnedCount: 8,
        monsterSummary: { byKey: { skeleton: 8 }, byRank: { normal: 8 } },
    });
    const breakSide = findSideTarget(breakRun.run);
    const breakHost = fakeHost(breakRun.profile);
    acceptAndPlace(breakRun.run, breakSide, breakRun.profile, breakHost);
    const breakController = new QuestController(breakHost);
    breakController.consumeFact(breakRun.run, floorFact(breakRun.run, QUEST_FACT_TYPES.BOSS_SUMMONED,
        { bossId: 's07-boss', bossKey: 'charon', count: 1, summonIndex: 1 }, QUEST_FACT_ORIGINS.COMBAT));
    tickSideQuests(breakRun.run, breakHost);
    const breakMid = breakSide.state;
    breakController.consumeFact(breakRun.run, floorFact(breakRun.run, QUEST_FACT_TYPES.BOSS_SUMMONED,
        { bossId: 's07-boss', bossKey: 'charon', count: 2, summonIndex: 2 }, QUEST_FACT_ORIGINS.COMBAT));
    tickSideQuests(breakRun.run, breakHost);
    const breakDoneRun = chapterRun('s07-break-done', 4705, 5, {
        sideTemplates: ['side_break_ritual'], spawnedCount: 8,
        monsterSummary: { byKey: { skeleton: 8 }, byRank: { normal: 8 } },
    });
    const breakDoneSide = findSideTarget(breakDoneRun.run);
    const breakDoneHost = fakeHost(breakDoneRun.profile);
    acceptAndPlace(breakDoneRun.run, breakDoneSide, breakDoneRun.profile, breakDoneHost);
    const breakDoneController = new QuestController(breakDoneHost);
    for (const uid of breakDoneSide.steps[0].targetUids) {
        breakDoneController.consumeFact(breakDoneRun.run, floorFact(breakDoneRun.run, QUEST_FACT_TYPES.INTERACT_COMMITTED,
            { targetUid: uid, stepKey: 'side-ritual-altar' }, QUEST_FACT_ORIGINS.ENVIRONMENT));
    }
    check('s07.break_ritual', breakMid === QUEST_SIDE_STATES.ACCEPTED
        && breakSide.state === QUEST_SIDE_STATES.FAILED
        && breakSide.failureReason === 'boss_summons'
        && breakDoneSide.state === QUEST_SIDE_STATES.COMPLETED,
    JSON.stringify({ mid: breakMid, failed: breakSide.state, done: breakDoneSide.state }));

    // 64. SID14 斩首：Boss 交战后才开始 120 秒计时；超时失败，限时内击杀完成。
    const decapRun = chapterRun('s07-decap', 4805, 5, {
        sideTemplates: ['side_decapitation'], spawnedCount: 8,
        monsterSummary: { byKey: { skeleton: 8 }, byRank: { normal: 8 } },
    });
    const decapSide = findSideTarget(decapRun.run);
    const decapHost = fakeHost(decapRun.profile);
    acceptAndPlace(decapRun.run, decapSide, decapRun.profile, decapHost);
    const decapController = new QuestController(decapHost);
    const decapBeforeEngage = decapSide.deadlineAt;
    decapController.consumeFact(decapRun.run, floorFact(decapRun.run, QUEST_FACT_TYPES.BOSS_ENGAGED,
        { bossId: 's07-boss', bossKey: 'charon' }, QUEST_FACT_ORIGINS.COMBAT));
    tickSideQuests(decapRun.run, decapHost);
    decapRun.run.clockMs = 119999;
    tickSideQuests(decapRun.run, decapHost);
    const decapAtLimit = decapSide.state;
    decapRun.run.clockMs = 120001;
    tickSideQuests(decapRun.run, decapHost);
    const decapDoneRun = chapterRun('s07-decap-done', 4905, 5, {
        sideTemplates: ['side_decapitation'], spawnedCount: 8,
        monsterSummary: { byKey: { skeleton: 8 }, byRank: { normal: 8 } },
    });
    const decapDoneSide = findSideTarget(decapDoneRun.run);
    const decapDoneHost = fakeHost(decapDoneRun.profile);
    acceptAndPlace(decapDoneRun.run, decapDoneSide, decapDoneRun.profile, decapDoneHost);
    const decapDoneController = new QuestController(decapDoneHost);
    decapDoneController.consumeFact(decapDoneRun.run, floorFact(decapDoneRun.run, QUEST_FACT_TYPES.BOSS_ENGAGED,
        { bossId: 's07-boss', bossKey: 'charon' }, QUEST_FACT_ORIGINS.COMBAT));
    decapDoneController.consumeFact(decapDoneRun.run, floorFact(decapDoneRun.run, QUEST_FACT_TYPES.BOSS_KILLED,
        { bossId: 's07-boss', bossKey: 'charon' }, QUEST_FACT_ORIGINS.COMBAT));
    check('s07.decapitation', decapBeforeEngage === 0
        && decapSide.timerStartedAt === 0
        && decapSide.state === QUEST_SIDE_STATES.FAILED && decapSide.failureReason === 'timeout'
        && decapAtLimit === QUEST_SIDE_STATES.ACCEPTED
        && decapDoneSide.state === QUEST_SIDE_STATES.COMPLETED,
    JSON.stringify({ before: decapBeforeEngage, limit: decapAtLimit, failed: decapSide.state, done: decapDoneSide.state }));

    // 65. SID09 符文猎取与 SID15 词缀悬赏：只计对应拾取/词缀事实。
    const runeRun = chapterRun('s07-runes', 5003, 3, {
        sideTemplates: ['side_runes'], spawnedCount: 6,
        monsterSummary: { byKey: { skeleton: 6 }, byRank: { normal: 6 } },
    });
    const runeSide = findSideTarget(runeRun.run);
    const runeHost = fakeHost(runeRun.profile);
    acceptAndPlace(runeRun.run, runeSide, runeRun.profile, runeHost);
    const runeController = new QuestController(runeHost);
    runeController.consumeFact(runeRun.run, floorFact(runeRun.run, QUEST_FACT_TYPES.ITEM_PICKED,
        { itemId: 'rune-wrong', kind: 'gem' }, QUEST_FACT_ORIGINS.COMBAT));
    const runeWrong = runeSide.steps[0].progress;
    runeController.consumeFact(runeRun.run, floorFact(runeRun.run, QUEST_FACT_TYPES.ITEM_PICKED,
        { itemId: 'rune-1', kind: 'rune' }, QUEST_FACT_ORIGINS.COMBAT));
    runeController.consumeFact(runeRun.run, floorFact(runeRun.run, QUEST_FACT_TYPES.ITEM_PICKED,
        { itemId: 'rune-2', kind: 'rune' }, QUEST_FACT_ORIGINS.COMBAT));
    const affixRun = chapterRun('s07-affix', 5103, 3, {
        sideTemplates: ['side_affix_bounty'], spawnedCount: 6,
        monsterSummary: {
            byKey: { skeleton: 6 }, byRank: { normal: 4, elite: 2 },
            eliteCount: 2, affixes: { frost: { count: 2, name: '冰冷强化', monsterKey: 'skeleton' } },
        },
    });
    const affixSide = findSideTarget(affixRun.run);
    const affixHost = fakeHost(affixRun.profile);
    acceptAndPlace(affixRun.run, affixSide, affixRun.profile, affixHost);
    const affixController = new QuestController(affixHost);
    affixController.consumeFact(affixRun.run, floorFact(affixRun.run, QUEST_FACT_TYPES.MONSTER_KILLED,
        { monsterId: 'affix-wrong', key: 'skeleton', rank: 'elite', eliteMods: ['fire'] }, QUEST_FACT_ORIGINS.COMBAT));
    const affixWrong = affixSide.steps[0].progress;
    affixController.consumeFact(affixRun.run, floorFact(affixRun.run, QUEST_FACT_TYPES.MONSTER_KILLED,
        { monsterId: 'affix-right', key: 'skeleton', rank: 'elite', eliteMods: ['frost'] }, QUEST_FACT_ORIGINS.COMBAT));
    check('s07.runes_affix', runeWrong === 0 && runeSide.state === QUEST_SIDE_STATES.COMPLETED
        && affixWrong === 0 && affixSide.state === QUEST_SIDE_STATES.COMPLETED
        && runeSide.receiptKey === sideReceiptKey(3, 'side_runes')
        && affixSide.receiptKey === sideReceiptKey(3, 'side_affix_bounty'),
    JSON.stringify({ runeWrong, rune: runeSide.state, affixWrong, affix: affixSide.state }));

    // 66. 危险快照：倒计时只在接取后 running；失败/完成不再显示奖励。
    const timerSnap = floorQuestSnapshot(timedRun.run, timedRun.profile).sides
        .find((side) => side.templateId === 'SID11');
    const dangerSnap = floorQuestSnapshot(dangerGen.run, dangerGen.profile).sides
        .find((side) => side.templateId === 'SID10');
    check('s07.snapshot', timerSnap?.dangerous === true && timerSnap?.timer?.limitMs === 90000
        && timerSnap?.failed === true && timerSnap?.reward === null
        && dangerSnap?.dangerous === true && dangerSnap?.timer === null
        && dangerSnap?.reward?.item?.rarity === 'rare',
    JSON.stringify({ timer: timerSnap?.timer, dangerReward: dangerSnap?.reward }));

    /* ---------------- S07.2：7～9 层、锚点/尖塔与终章 Boss ---------------- */
    // 67. 第三/终章元数据：7～8 层锚点，9 层尖塔；没有第四枚烬印，奖励延迟。
    const ch7 = chapterForDepth(7);
    const ch8 = chapterForDepth(8);
    const ch9 = chapterForDepth(9);
    check('s07.chapters', ch7?.id === 4 && ch8?.id === 4 && ch9?.id === 5
        && ch7.name === '第三章 · 三印归位' && ch9.name === '终章 · 回响尽头'
        && ch7.theme === '回响深处' && ch9.theme === '裂隙核心'
        && ch7.bossName === '三印守门者' && ch9.bossName === '回响之影'
        && ch7.chapterEndDepth === 8 && ch9.chapterEndDepth === 9
        && chapterRewardDeferred(ch7) && chapterRewardDeferred(ch9)
        && !chapterHasSeal(ch7) && !chapterHasSeal(ch9)
        && bossKeyForDepth(7) === 'warden' && bossKeyForDepth(9) === 'echo_shadow',
    JSON.stringify({ ch7: ch7?.name, ch9: ch9?.name }));

    // 68. 真实主线夹具：7/8 层三座烬印锚点，9 层三座裂隙尖塔，步骤与最终交互齐全。
    const anchorRun = chapterRun('s07-anchor', 7008, 8);
    const spireRun = chapterRun('s07-spire', 9009, 9);
    const anchorMain = findMainTarget(anchorRun.run);
    const spireMain = findMainTarget(spireRun.run);
    const anchorObjects = (anchorRun.run.interactables || []).filter((entry) => entry.kind === 'seal_anchor');
    const spireObjects = (spireRun.run.interactables || []).filter((entry) => entry.kind === 'rift_spire');
    check('s07.ritual_objects', anchorRun.uids.length === 3 && spireRun.uids.length === 3
        && anchorObjects.length === 3 && spireObjects.length === 3
        && anchorMain?.stepLabels?.ritual === '安放烬印'
        && anchorMain?.stepLabels?.final === '取回三印回响'
        && spireMain?.stepLabels?.ritual === '关闭裂隙尖塔'
        && spireMain?.stepLabels?.final === '封印裂隙'
        && floorQuestSnapshot(anchorRun.run, anchorRun.profile).main?.steps?.[0]?.required === 3
        && floorQuestSnapshot(spireRun.run, spireRun.profile).main?.steps?.[0]?.required === 3,
    JSON.stringify({ anchors: anchorObjects.length, spires: spireObjects.length }));

    // 69. “回响之影”独立 Boss 数据：技能组合、体型、冷色与台词均不同于既有 Boss。
    const wardenBoss = BOSS_BY_KEY.warden;
    const echoBoss = BOSS_BY_KEY.echo_shadow;
    const echoAbilityIds = new Set((echoBoss?.abilities || []).map((entry) => entry.id));
    check('s07.boss_data', wardenBoss?.name === '三印守门者'
        && wardenBoss?.key === 'warden' && Array.isArray(wardenBoss?.abilities)
        && echoBoss?.name === '回响之影' && echoBoss?.key === 'echo_shadow'
        && echoBoss?.hp > wardenBoss?.hp && echoBoss?.element === 'cold'
        && echoBoss?.accent === '#83c7bb' && echoBoss?.radius >= 30
        && echoAbilityIds.size === 4
        && echoAbilityIds.has('fan') && echoAbilityIds.has('nova')
        && echoAbilityIds.has('charge') && echoAbilityIds.has('summon')
        && typeof echoBoss?.quote === 'string' && echoBoss.quote.includes('回响'),
    JSON.stringify({ warden: wardenBoss?.name, echo: echoBoss?.name, abilities: [...echoAbilityIds] }));

    // 70. 8/9 层首通只封存章节回响，不生成二选一/称号/自动奖励；1～6 章末逻辑保持。
    const deferredRun = chapterRun('s07-deferred', 8009, 8);
    const deferredSnap = floorQuestSnapshot(deferredRun.run, deferredRun.profile);
    const earlierRun = chapterRun('s07-chapter6', 6006, 6);
    const earlierSnap = floorQuestSnapshot(earlierRun.run, earlierRun.profile);
    check('s07.reward_deferred', deferredRun.run.quests.chapterReward === null
        && deferredSnap.chapter?.rewardDeferred === true
        && deferredSnap.chapter?.hasSeal === false
        && deferredSnap.chapter?.chapterRewardState === 'deferred'
        && earlierRun.run.quests.chapterReward !== null
        && earlierSnap.chapter?.hasSeal === true
        && earlierSnap.chapter?.chapterRewardState === 'pending',
    JSON.stringify({ deferred: deferredSnap.chapter?.chapterRewardState, earlier: earlierSnap.chapter?.chapterRewardState }));

    // 71. 覆盖连续：1～9 层全部 full 且有章节/仪式，10 层回到 legacy。
    let continuousCoverage = true;
    for (let depth = 1; depth <= 9; depth++) {
        continuousCoverage = continuousCoverage
            && questModeForDepth(depth) === QUEST_MODE.FULL
            && !!chapterForDepth(depth) && !!ritualForDepth(depth)
            && ritualForDepth(depth).count >= 2;
    }
    check('s07.coverage', continuousCoverage
        && questModeForDepth(10) === QUEST_MODE.LEGACY
        && isCoveredDepth(9) === true && isCoveredDepth(10) === false);

    /* ---------------- S07.3：章节二选一、终章结算与无尽 ---------------- */
    // 72. 第三章首通生成套装/暗金二选一，未选择时保持 pending，不提前写章节凭据。
    const choiceRun = chapterRun('s07-choice', 8808, 8);
    const choiceHost = fakeHost(choiceRun.profile);
    const choiceResult = commitDeferredChapterReward(choiceRun.run, choiceRun.profile, choiceHost);
    const choicePending = choiceRun.profile.quest.pending.find((entry) => entry.kind === QUEST_PENDING_KINDS.CHOICE);
    const choiceSnap = floorQuestSnapshot(choiceRun.run, choiceRun.profile);
    check('s07.choice_pending', choiceResult.reason === 'choice_pending' && !!choicePending
        && choicePending.options?.length === 2
        && choicePending.options.every((option) => option.kind === 'item' && !!option.item?.name)
        && choicePending.sourceKey === chapterReceiptKey(4)
        && !choiceRun.profile.quest.receipts.includes(chapterReceiptKey(4))
        && choiceSnap.chapter?.chapterRewardState === 'choice_pending'
        && choiceSnap.chapter?.chapterClaimed === false,
    JSON.stringify({ reason: choiceResult.reason, options: choicePending?.options?.map((option) => option.id) }));

    // 73. 选择一次即入包并写 chapter:c4；重复选择不再发第二件。
    const choiceItemsBefore = choiceRun.profile.inventory.length;
    const chooseResult = choosePendingReward(choiceRun.profile, choicePending.id, 'set', choiceHost);
    const chooseAgain = choosePendingReward(choiceRun.profile, choicePending.id, 'set', choiceHost);
    const choiceAfter = floorQuestSnapshot(choiceRun.run, choiceRun.profile);
    check('s07.choice_apply', chooseResult.ok === true
        && choiceRun.profile.inventory.length === choiceItemsBefore + 1
        && !choiceRun.profile.quest.pending.some((entry) => entry.id === choicePending.id)
        && choiceRun.profile.quest.receipts.includes(chapterReceiptKey(4))
        && choiceRun.profile.quest.chapters['4']?.rewardClaimed === true
        && choiceAfter.chapter?.chapterRewardState === 'already_granted'
        && chooseAgain.ok === false && chooseAgain.reason === 'not_found',
    JSON.stringify({ choice: chooseResult, again: chooseAgain }));

    // 74. 满包选择失败时保留 pending，不写凭据。
    const fullChoiceRun = chapterRun('s07-choice-full', 8809, 8);
    const fullChoiceHost = fakeHost(fullChoiceRun.profile, { inventoryFull: true });
    commitDeferredChapterReward(fullChoiceRun.run, fullChoiceRun.profile, fullChoiceHost);
    const fullChoicePending = fullChoiceRun.profile.quest.pending.find((entry) => entry.kind === QUEST_PENDING_KINDS.CHOICE);
    const fullChoose = choosePendingReward(fullChoiceRun.profile, fullChoicePending.id, 'unique', fullChoiceHost);
    check('s07.choice_full', fullChoose.ok === false
        && ['背包已满', 'inventory_full'].includes(fullChoose.reason)
        && fullChoiceRun.profile.quest.pending.some((entry) => entry.id === fullChoicePending.id)
        && !fullChoiceRun.profile.quest.receipts.includes(chapterReceiptKey(4)),
    JSON.stringify(fullChoose));

    // 75. 终章首通结算暗金、称号与无尽解锁；重复结算不再发第二件/第二个称号。
    const finaleRun = chapterRun('s07-finale', 9909, 9);
    const finaleHost = fakeHost(finaleRun.profile);
    const finaleBefore = finaleRun.profile.inventory.length;
    const finaleResult = commitDeferredChapterReward(finaleRun.run, finaleRun.profile, finaleHost);
    const finaleAgain = commitDeferredChapterReward(finaleRun.run, finaleRun.profile, finaleHost);
    check('s07.finale_reward', finaleResult.granted === true
        && finaleResult.itemName
        && finaleRun.profile.inventory.length === finaleBefore + 1
        && finaleRun.profile.quest.receipts.includes(chapterReceiptKey(5))
        && finaleRun.profile.quest.titles.filter((title) => title === QUEST_TITLE_FINALE).length === 1
        && finaleRun.profile.quest.endless?.unlocked === true
        && finaleRun.profile.quest.chapters['5']?.rewardClaimed === true
        && finaleRun.profile.quest.fragments.memory === false
        && finaleRun.profile.quest.fragments.life === false
        && finaleRun.profile.quest.fragments.price === false
        && finaleAgain.reason === 'receipt_exists'
        && finaleRun.profile.inventory.length === finaleBefore + 1,
    JSON.stringify({ finale: finaleResult, again: finaleAgain, titles: finaleRun.profile.quest.titles }));

    // 76. 重载清洗保留二选一真实装备选项、称号与无尽解锁。
    const restoreRun = chapterRun('s07-restore', 8810, 8);
    commitDeferredChapterReward(restoreRun.run, restoreRun.profile, fakeHost(restoreRun.profile));
    const restored = sanitizeProfile(restoreRun.profile);
    const restoredPending = restored.quest.pending.find((entry) => entry.kind === QUEST_PENDING_KINDS.CHOICE);
    const restoredChoose = choosePendingReward(restored, restoredPending.id, 'unique', fakeHost(restored));
    const finaleSaved = sanitizeProfile(finaleRun.profile);
    check('s07.persist', !!restoredPending?.options?.find((option) => option.id === 'unique')?.item?.name
        && restoredChoose.ok === true
        && restored.quest.receipts.includes(chapterReceiptKey(4))
        && finaleSaved.quest.titles.includes(QUEST_TITLE_FINALE)
        && finaleSaved.quest.endless?.unlocked === true
        && QUEST_ENDLESS_UNLOCK_DEPTH === 10,
    JSON.stringify({ pending: restoredPending?.options?.map((option) => option.id), titles: finaleSaved.quest.titles }));

    /* ---------------- S08：综合回归与节奏收口 ---------------- */
    // 77. 四职业旧档迁移：资产/等级/深度保留，quest 默认包建立且连续清洗幂等。
    const classMigrations = ['sorceress', 'paladin', 'berserker', 'druid'].map((classId) => {
        const raw = createProfile(classId);
        raw.version = 4;
        delete raw.quest;
        raw.gold = 500;
        raw.level = 3;
        raw.maxDepth = 2;
        const first = sanitizeProfile(raw);
        const second = sanitizeProfile(first);
        return !!first && first.gold === 500 && first.level === 3 && first.maxDepth === 2
            && first.quest.version === 1 && first.quest.compat === 'current'
            && first.quest.firstClears.length === 0
            && JSON.stringify(first.quest) === JSON.stringify(second.quest);
    });
    check('s08.class_migration', classMigrations.every(Boolean), JSON.stringify(classMigrations));

    // 78. 多槽隔离：两个角色槽的首通/凭据不互相污染。
    const slotA = createProfile('sorceress');
    slotA.quest.firstClears = [1];
    slotA.quest.receipts = ['main:d1'];
    const slotB = createProfile('paladin');
    slotB.quest.firstClears = [2, 3];
    slotB.quest.receipts = ['main:d2'];
    const cleanSlotA = sanitizeProfile(slotA);
    const cleanSlotB = sanitizeProfile(slotB);
    check('s08.slot_isolation', cleanSlotA.quest.firstClears.join(',') === '1'
        && cleanSlotB.quest.firstClears.join(',') === '2,3'
        && !cleanSlotA.quest.receipts.includes('main:d2')
        && !cleanSlotB.quest.receipts.includes('main:d1')
        && cleanSlotA.classId === 'sorceress' && cleanSlotB.classId === 'paladin');

    // 79. 章节/仪式/覆盖与烬印边界：1～9 层连续，7～9 层不新增第四枚烬印。
    const s08ChapterIds = QUEST_CHAPTERS.map((chapter) => chapter.id).join(',');
    const s08Rituals = [1, 2, 3, 4, 5, 6, 7, 8, 9]
        .map((depth) => ritualForDepth(depth)?.count || 0).join(',');
    check('s08.chapters', s08ChapterIds === '1,2,3,4,5'
        && s08Rituals === '2,2,3,3,3,3,3,3,3'
        && chapterHasSeal(chapterForDepth(1)) && chapterHasSeal(chapterForDepth(4))
        && chapterHasSeal(chapterForDepth(6))
        && !chapterHasSeal(chapterForDepth(7)) && !chapterHasSeal(chapterForDepth(9))
        && chapterRewardDeferred(chapterForDepth(8)) && chapterRewardDeferred(chapterForDepth(9))
        && chapterForDepth(10) === null && ritualForDepth(10) === null,
    JSON.stringify({ chapters: s08ChapterIds, rituals: s08Rituals }));

    // 80. 十六种支线 ID/模板唯一，层级与奖励规格齐全，危险目标从第 4 层起。
    const s08Ids = QUEST_SIDE_TEMPLATES.map((template) => template.id);
    const s08Names = QUEST_SIDE_TEMPLATES.map((template) => template.template);
    const s08Danger = QUEST_SIDE_TEMPLATES.filter((template) => template.dangerous);
    check('s08.side_templates', s08Ids.length === 16
        && new Set(s08Ids).size === 16 && new Set(s08Names).size === 16
        && Array.from({ length: 16 }, (_, i) => `SID${String(i + 1).padStart(2, '0')}`)
            .every((id) => s08Ids.includes(id))
        && QUEST_SIDE_TEMPLATES.every((template) => template.minDepth >= 1 && template.minDepth <= 9)
        && QUEST_SIDE_TEMPLATES.every((template) => !!template.reward)
        && s08Danger.length >= 1
        && s08Danger.every((template) => template.minDepth >= QUEST_SIDE_LIMITS.dangerMinDepth),
    JSON.stringify({ ids: s08Ids.length, danger: s08Danger.length }));

    // 81. 节奏与奖励预算：二者随层数单调增长；引导 90 秒节流、2 项并行。
    const s08MainGold = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((depth) => mainRewardGold(depth));
    const s08SideGold = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((depth) => sideRewardGold(depth));
    const s08Monotonic = (values) => values.every((value, index) => index === 0 || value >= values[index - 1]);
    check('s08.pacing_budget', s08Monotonic(s08MainGold) && s08Monotonic(s08SideGold)
        && s08MainGold[0] > 0 && s08SideGold[0] > 0
        && s08SideGold[s08SideGold.length - 1] > s08SideGold[0]
        && QUEST_SIDE_LIMITS.offerCount === 2 && QUEST_SIDE_LIMITS.maxAccepted === 2
        && QUEST_SIDE_LIMITS.dangerousChance === 0.35
        && QUEST_GUIDE.rateLimitMs === 90000 && QUEST_GUIDE.queueLimit === 4,
    JSON.stringify({ main: s08MainGold, side: s08SideGold }));

    // 82. 本地漏斗只读投影：完成数/待领取/当前支线状态均来自既有凭据与 run。
    const funnelProfile = createProfile('sorceress');
    funnelProfile.quest.firstClears = [1, 2];
    funnelProfile.quest.receipts = ['main:d1', 'side:d1:side_subjugation', 'chapter:c1'];
    funnelProfile.quest.pending = [{ id: 'funnel-pending', kind: QUEST_PENDING_KINDS.MATERIAL }];
    funnelProfile.quest.titles = [QUEST_TITLE_FINALE];
    funnelProfile.quest.endless = { unlocked: true };
    const funnelRun = {
        depth: 3,
        quests: {
            mode: QUEST_MODE.FULL,
            targets: [
                { kind: QUEST_TARGET_KINDS.MAIN, state: 'accepted' },
                { kind: QUEST_TARGET_KINDS.SIDE, state: 'completed' },
                { kind: QUEST_TARGET_KINDS.SIDE, state: 'failed' },
                { kind: QUEST_TARGET_KINDS.SIDE, state: 'offered' },
            ],
        },
    };
    const funnel = questFunnel(funnelProfile, funnelRun);
    check('s08.funnel_projection', funnel.firstClears === 2 && funnel.deepestFirstClear === 2
        && funnel.chapterClears === 1 && funnel.sideCompletions === 1
        && funnel.pending === 1 && funnel.titles === 1 && funnel.endless === true
        && funnel.runDepth === 3 && funnel.sidesOffered === 3
        && funnel.sidesCompleted === 1 && funnel.sidesFailed === 1 && funnel.sidesPending === 1
        && funnel.sidesOffered === funnel.sidesAccepted + funnel.sidesCompleted
            + funnel.sidesFailed + funnel.sidesPending + funnel.sidesExpired,
    JSON.stringify(funnel));

    // 83. 终章边界保持：第 10 层不发放章节奖励/新烬印，称号与无尽解锁只来自终章档案。
    const finaleProfile = sanitizeProfile(finaleRun.profile);
    const endlessFixture = chapterRun('s08-endless', 10010, 10);
    const endlessSnapshot = floorQuestSnapshot(endlessFixture.run, endlessFixture.profile);
    check('s08.endless_boundary', QUEST_ENDLESS_UNLOCK_DEPTH === 10
        && endlessSnapshot.depth === 10 && endlessSnapshot.mode === QUEST_MODE.LEGACY
        && endlessSnapshot.chapter === null && endlessSnapshot.main === null
        && finaleProfile.quest.titles.includes(QUEST_TITLE_FINALE)
        && finaleProfile.quest.endless.unlocked === true
        && QUEST_REWARD.mainGoldBase === 80 && QUEST_REWARD.sideGoldBase === 90,
    JSON.stringify({ mode: endlessSnapshot.mode, titles: finaleProfile.quest.titles }));

    return {
        assertions,
        failures,
        failedCases: failedCases.join(','),
        cases: seen.length,
        source: 'quest-systems-domain',
    };
}
