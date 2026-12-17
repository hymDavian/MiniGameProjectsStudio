/**
 * 预览自测合同：只读观察真实任务底座，动作只走真实入口。
 * S02.2 增加交互对象的真实前态、拒绝检查点和世界点击/引导动作；
 * 不生成支线、不发奖励、不写首通。
 */
import { createProfile, sanitizeProfile, deriveStats } from '../game/player.js';
import { createEquipment, materialKey } from '../game/itemFactory.js';
import { createRng } from '../game/rng.js';
import { MONSTERS } from '../game/data/monsters.js';
import {
    questSummary, interactableSnapshot, targetSnapshot, pendingSnapshot,
    floorQuestSnapshot, findMainTarget, findSideTarget, sanitizeQuestProfile,
} from '../game/quests.js';
import {
    QUEST_FACT_TYPES, QUEST_FACT_ORIGINS, QUEST_LIMITS, TUTORIAL_END_HINT,
    QUEST_MAIN_D1, QUEST_MODE, QUEST_SIDE_STATES, QUEST_SIDE_TEMPLATES,
    mainReceiptKey, chapterForDepth, isChapterEndDepth, ritualForDepth,
    chapterHasSeal, chapterRewardDeferred, QUEST_CHAPTERS, QUEST_SIDE_LIMITS,
    QUEST_REWARD, mainRewardGold, sideRewardGold, QUEST_GUIDE,
} from '../game/data/quests.js';
import {
    chapterTimeline, sealSlots, recommendNext, deathAdvice, pendingEntryLabel, questFunnel,
} from '../game/guidance.js';
import { isWalkable, hasLineOfSight, worldToTile, MAP_W } from '../game/dungeon.js';
import {
    campSnapshot, validateCampLayout, campStationById, nearestCampStation,
    isCampWalkable, campStationAtPoint,
} from '../game/camp.js';
import { loadJson } from '../core/save.js';
import { loadingSnapshot, subscribeLoading } from '../game/loading.js';
import { TUNING } from '../config/tuning.js';
import { runQuestSystemsRegression } from './questSystemsRegression.js';

let lastMigration = null;
let regression = null;
let lastFactDup = null;
let lastRealKill = null;
let lastSaveCheck = null;
let lastInteract = null;
let lastInteractScenario = null;
let lastPortal = null;
let lastQuestKill = null;
let lastQuestInteract = null;
let lastQuestClaim = null;
let lastQuestReenter = null;
let saveFailWindow = null;
let interactFixtureSeq = 0;

function parseArgs(args) {
    if (!args) return {};
    if (typeof args === 'object') return args;
    if (typeof args === 'string') {
        try { return JSON.parse(args); } catch { return {}; }
    }
    return {};
}

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

/** 启动菜单首帧必须先由 boot.js 确认，避免测试动作抢先切走菜单。 */
async function waitForGameReady(timeoutMs = 30000) {
    const started = Date.now();
    while (Date.now() - started < timeoutMs) {
        if (window.__DARK_ECHO__?.app && window.__DARK_ECHO_READY__ === true) return true;
        await sleep(100);
    }
    throw new Error('game_not_ready');
}

/** 地牢首帧/模型准备期间输入与战斗被暂停；真实击杀前等待加载结束。 */
async function waitLoadingReady(timeoutMs = 8000) {
    // enterDungeon/continueGame 会先改 Store，再由订阅器启动加载层；先留一个
    // 有界观察窗口，避免在 loading.begin 尚未同步到快照时提前返回并点击遮罩。
    const started = Date.now();
    let observedLoading = false;
    while (Date.now() - started < timeoutMs) {
        const snapshot = loadingSnapshot();
        if (snapshot.blocking || snapshot.active) observedLoading = true;
        if (!snapshot.blocking && !snapshot.active && (observedLoading || Date.now() - started >= 180)) return true;
        await sleep(40);
    }
    const final = loadingSnapshot();
    return !final.blocking && !final.active;
}

function legacySample() {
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

function migrateSample() {
    const first = sanitizeProfile(legacySample());
    if (!first) return { ok: false, reason: 'sanitize_failed' };
    const second = sanitizeProfile(first);
    const assetsIntact = first.gold === 3210 && first.level === 9
        && first.inventory.length === 2 && first.stash.length === 1 && first.maxDepth === 7;
    const idempotent = !!second
        && JSON.stringify(first.quest) === JSON.stringify(second.quest)
        && first.maxDepth === second.maxDepth
        && first.inventory.length === second.inventory.length;
    const ok = assetsIntact && idempotent
        && first.quest.version === 1 && first.quest.compat === 'current'
        && first.quest.firstClears.length === 0 && first.quest.pending.length === 0;
    lastMigration = {
        ok,
        maxDepth: first.maxDepth,
        inventoryCount: first.inventory.length,
        gold: first.gold,
        tutorialStep: first.tutorial?.step || 'none',
        firstClears: first.quest.firstClears.slice(),
        compat: first.quest.compat,
        idempotent,
    };
    return lastMigration;
}

/* ------------------------------------------------------------------ */
/* S08：综合回归矩阵（迁移/多槽/节奏/漏斗/职业/系统入口）               */
/* ------------------------------------------------------------------ */

function s08MigrationMatrix() {
    const classes = ['sorceress', 'paladin', 'berserker', 'druid'];
    const rng = createRng(20261120);
    const classResults = classes.map((classId, index) => {
        const raw = createProfile(classId);
        raw.version = 4;
        delete raw.quest;
        raw.gold = 1000 + index * 100;
        raw.level = 5 + index;
        raw.maxDepth = 3 + index;
        raw.inventory = [createEquipment(rng, 1 + index, 'magic', 'staff0')];
        const first = sanitizeProfile(raw);
        const second = sanitizeProfile(first);
        const assets = !!first && first.gold === raw.gold && first.level === raw.level
            && first.inventory.length === 1 && first.maxDepth === raw.maxDepth;
        const defaults = first?.quest?.version === 1 && first.quest.compat === 'current'
            && first.quest.firstClears.length === 0 && first.quest.pending.length === 0;
        const idempotent = !!second && JSON.stringify(first.quest) === JSON.stringify(second.quest);
        return { classId, ok: assets && defaults && idempotent, assets, defaults, idempotent };
    });
    const futureRaw = createProfile('sorceress');
    futureRaw.version = 4;
    futureRaw.quest = { version: 2, firstClears: [3], receipts: ['main:d3'] };
    const future = sanitizeProfile(futureRaw);
    const futureOk = future?.quest?.compat === 'future' && future.quest.firstClears.length === 0
        && future.quest.receipts.length === 0;
    const validItem = createEquipment(rng, 2, 'normal', 'ring0');
    const pending = sanitizeQuestProfile({
        version: 1,
        pending: [
            { id: 'bad-item', kind: 'item', item: null },
            { id: 'bad-choice', kind: 'choice', options: [] },
            { id: 'good-item', kind: 'item', item: validItem, sourceKey: 'side:test', depth: 1 },
        ],
    }, { maxDepth: 7 });
    const pendingOk = pending.pending.length === 1 && pending.pending[0].id === 'good-item';
    const slotA = createProfile('sorceress');
    slotA.quest.firstClears = [1];
    slotA.quest.receipts = ['main:d1'];
    const slotB = createProfile('paladin');
    slotB.quest.firstClears = [2, 3];
    slotB.quest.receipts = ['main:d2'];
    const cleanA = sanitizeProfile(slotA);
    const cleanB = sanitizeProfile(slotB);
    const slotOk = cleanA.quest.firstClears.join(',') === '1'
        && cleanB.quest.firstClears.join(',') === '2,3'
        && !cleanA.quest.receipts.includes('main:d2')
        && !cleanB.quest.receipts.includes('main:d1');
    const classesOk = classResults.every((row) => row.ok);
    return {
        ok: classesOk && futureOk && pendingOk && slotOk,
        classCount: classResults.length,
        classes: classResults.map((row) => `${row.classId}:${row.ok ? 1 : 0}`).join('|'),
        classesOk,
        futureOk,
        pendingOk,
        slotOk,
        futureCompat: future?.quest?.compat || '',
        pendingCount: pending.pending.length,
        firstClearsA: cleanA.quest.firstClears.join(','),
        firstClearsB: cleanB.quest.firstClears.join(','),
    };
}

function s08PacingMatrix() {
    const chapterIds = QUEST_CHAPTERS.map((chapter) => chapter.id).join(',');
    const ranges = QUEST_CHAPTERS.map((chapter) => `${chapter.fromDepth}-${chapter.toDepth}`).join(',');
    const seals = QUEST_CHAPTERS.map((chapter) => (chapterHasSeal(chapter) ? '1' : '0')).join('');
    const deferred = QUEST_CHAPTERS.map((chapter) => (chapterRewardDeferred(chapter) ? '1' : '0')).join('');
    const rituals = [1, 2, 3, 4, 5, 6, 7, 8, 9]
        .map((depth) => ritualForDepth(depth)?.count || 0).join(',');
    const ids = QUEST_SIDE_TEMPLATES.map((template) => template.id);
    const names = QUEST_SIDE_TEMPLATES.map((template) => template.template);
    const uniqueOk = new Set(ids).size === ids.length && new Set(names).size === names.length;
    const allSixteen = Array.from({ length: 16 }, (_, i) => `SID${String(i + 1).padStart(2, '0')}`)
        .every((id) => ids.includes(id));
    const minDepthsOk = QUEST_SIDE_TEMPLATES.every((template) => template.minDepth >= 1 && template.minDepth <= 9);
    const rewardsOk = QUEST_SIDE_TEMPLATES.every((template) => !!template.reward
        && (template.reward.gold || template.reward.item || template.reward.material
            || template.reward.potion || template.reward.buff || template.reward.reveal));
    const dangerTemplates = QUEST_SIDE_TEMPLATES.filter((template) => template.dangerous);
    const dangerOk = QUEST_SIDE_LIMITS.dangerMinDepth === 4
        && QUEST_SIDE_LIMITS.dangerousChance === 0.35
        && dangerTemplates.length >= 1
        && dangerTemplates.every((template) => template.minDepth >= 4);
    const guideOk = QUEST_GUIDE.rateLimitMs === 180000 && QUEST_GUIDE.queueLimit === 2;
    const offersOk = QUEST_SIDE_LIMITS.offerCount === 2 && QUEST_SIDE_LIMITS.maxAccepted === 2;
    const mainGold = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((depth) => mainRewardGold(depth));
    const sideGold = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((depth) => sideRewardGold(depth));
    const monotonic = (values) => values.every((value, index) => index === 0 || value >= values[index - 1]);
    const rewardsBudgetOk = monotonic(mainGold) && monotonic(sideGold)
        && sideGold[0] > 0 && sideGold[sideGold.length - 1] > sideGold[0];
    const boundaryOk = ritualForDepth(10) === null && chapterForDepth(10) === null;
    const ok = chapterIds === '1,2,3,4,5'
        && ranges === '1-2,3-4,5-6,7-8,9-9'
        && seals === '11100'
        && deferred === '00011'
        && rituals === '2,2,3,3,3,3,3,3,3'
        && uniqueOk && allSixteen && minDepthsOk && rewardsOk
        && dangerOk && guideOk && offersOk && rewardsBudgetOk && boundaryOk;
    return {
        ok,
        chapters: QUEST_CHAPTERS.length,
        ranges,
        seals,
        deferred,
        rituals,
        templateCount: QUEST_SIDE_TEMPLATES.length,
        dangerCount: dangerTemplates.length,
        guideRateMs: QUEST_GUIDE.rateLimitMs,
        guideQueue: QUEST_GUIDE.queueLimit,
        offerCount: QUEST_SIDE_LIMITS.offerCount,
        maxAccepted: QUEST_SIDE_LIMITS.maxAccepted,
        mainGold: mainGold.join(','),
        sideGold: sideGold.join(','),
        mainGoldEnd: mainGold[mainGold.length - 1],
        sideGoldEnd: sideGold[sideGold.length - 1],
        uniqueOk,
        allSixteen,
        rewardsBudgetOk,
    };
}

function s08FunnelSnapshot(game) {
    const state = game.app.store.get();
    return questFunnel(state.profile, state.run);
}

async function s08ClassMatrix(game, prepareCombatFn) {
    if (typeof prepareCombatFn !== 'function') return { ok: false, reason: 'combat_fixture_missing' };
    const classes = ['sorceress', 'paladin', 'berserker', 'druid'];
    const results = [];
    for (const classId of classes) {
        try {
            prepareCombatFn({ classId, mode: 'empty' });
        } catch (error) {
            results.push({ classId, ok: false, reason: `fixture:${error?.name || 'error'}` });
            continue;
        }
        await waitLoadingReady(15000);
        const run = game.app.store.get().run;
        const profile = game.app.store.get().profile;
        if (!run || !run.player) {
            results.push({ classId, ok: false, reason: 'no_run' });
            continue;
        }
        const p = run.player;
        const monster = game.world.createMonster(MONSTERS[0], p.x + 52, p.y, 1, 'normal', game.world.rng);
        monster.hp = monster.maxHp = 1;
        monster.speed = 0;
        monster.aggroed = false;
        monster.aggroRange = 0;
        monster.attackTimer = 1e9;
        run.monsters = [monster];
        p.attackCd = 0;
        const before = run.basicAttackCount || 0;
        for (let i = 0; i < 8 && !monster.dead; i++) {
            game.world.debugAttack(1, 0);
            await sleep(110);
        }
        const after = run.basicAttackCount || 0;
        results.push({
            classId,
            actual: profile?.classId || '',
            ok: profile?.classId === classId && after > before && monster.dead === true,
            attacks: after - before,
            killed: monster.dead === true,
        });
    }
    return {
        ok: results.length === classes.length && results.every((row) => row.ok),
        count: results.length,
        classes: results.map((row) => `${row.classId}:${row.ok ? 1 : 0}`).join('|'),
        results,
    };
}

async function s08SystemsProbe(game) {
    const w = game.world;
    let profile = game.app.store.get().profile;
    if (!profile) {
        ensureRunningSlot(game);
        profile = game.app.store.get().profile;
    }
    const out = {};
    // 装备：走真实 equip 入口；debugEquipItem 只提供合法前态。
    w.debugEquipItem?.();
    profile = game.app.store.get().profile;
    const item = profile?.inventory?.[profile.inventory.length - 1];
    const beforeEquip = profile?.equipment?.armor?.id || '';
    if (item) w.equip(item.id);
    out.equipped = !!item && profile?.equipment?.armor?.id === item.id
        && beforeEquip !== profile.equipment.armor.id;
    // 镶嵌：固定前态给带孔靴与堆叠符文，再走真实 socketGem 入口。
    const socketLab = w.debugSocketLab?.() || {};
    profile = game.app.store.get().profile;
    if (profile?.tutorial?.active) w.tutorial.skip();
    const uiBeforeSocket = game.app.store.get().ui;
    if (uiBeforeSocket) {
        // 清掉熔炉残留预留，避免旧 cube 凭证把可用符文扣成 0。
        uiBeforeSocket.cube = [];
        uiBeforeSocket.cubeRecipe = null;
    }
    const bootsId = profile?.equipment?.boots?.id || '';
    const runeKey = Object.keys(profile?.stackInventory || {}).find((key) => key.startsWith('rune:'));
    const socketPrepared = socketLab?.ok === true && (profile?.equipment?.boots?.sockets?.length || 0) > 0 && !!runeKey;
    if (socketPrepared && bootsId && runeKey) w.socketGem(bootsId, `stack:${runeKey}`);
    out.socket = socketPrepared;
    out.socketFilled = !!profile?.equipment?.boots?.sockets?.[0];
    out.socketInfo = `${socketLab?.ok ? 1 : 0}/${runeKey || '-'}/${profile?.equipment?.boots?.sockets?.length || 0}/${out.socketFilled ? 1 : 0}`;
    // 熔炉：固定前态后把材料与装备放入方块，再清空；只验证入口与容量。
    w.debugItemLab?.();
    profile = game.app.store.get().profile;
    const material = (profile?.inventory || []).find((entry) => materialKey(entry));
    const gear = (profile?.inventory || []).find((entry) => !materialKey(entry));
    if (material) w.cubeAdd(material.id);
    if (gear) w.cubeAdd(gear.id);
    out.cube = (game.app.store.get().ui?.cube || []).length >= 1;
    w.cubeClear();
    // 药水：真实 usePotion，检查药水消耗与法力回复。
    if (game.app.store.get().area === 'camp') w.resumeRun();
    const run = ensurePlayable(game);
    if (run) {
        const p = run.player;
        const beforeMp = Math.max(0, Number(profile?.potions?.mp) || 0);
        if (profile?.potions) profile.potions.mp = Math.max(1, beforeMp);
        p.mana = 0;
        p.potionCd = 0;
        const potion = w.usePotion('mp');
        out.potion = potion?.ok !== false && p.mana > 0
            && (profile?.potions?.mp || 0) === Math.max(1, beforeMp) - 1;
        out.manaAfter = Math.round(p.mana || 0);
    } else {
        out.potion = false;
        out.manaAfter = 0;
    }
    // 服务入口：真实营地交互，逐个打开/关闭；不购买、不扣费。
    if (game.app.store.get().area !== 'camp') {
        w.enterCamp('test');
        await waitLoadingReady(15000);
    }
    const stations = ['merchant', 'stash', 'forge', 'ember', 'gate', 'monument'];
    const opened = [];
    for (const id of stations) {
        if (!campStand(game, id)) {
            opened.push(`${id}:0`);
            continue;
        }
        const result = w.campInteract(id);
        const panel = game.app.store.get().ui?.openPanel || '';
        if (panel) w.closePanel();
        opened.push(`${id}:${result?.ok === true && !!panel ? 1 : 0}`);
    }
    out.services = opened.join('|');
    out.servicesOk = opened.every((entry) => entry.endsWith(':1'));
    out.ok = out.equipped && out.socket && out.cube && out.potion && out.servicesOk;
    return out;
}

function ensureRunningSlot(game) {
    const w = game.world;
    const state = game.app.store.get();
    if (state.run) {
        // 挂起远征仍在内存中；旧任务动作需要真实地牢上下文时恢复原 run。
        if (state.area === 'camp') w.resumeRun();
        return game.app.store.get().run;
    }
    const slot = w.firstEmptySlot();
    w.startNewGame('sorceress', slot < 0, slot >= 0 ? slot : undefined);
    // S04 起新角色先进入营地；任务/战斗回归需要真实第 1 层时再进入远征门。
    if (game.app.store.get().area === 'camp') w.enterDungeon(1);
    if (game.app.state && !game.app.state.is('playing')) game.app.state.setState('playing');
    return game.app.store.get().run;
}

function duplicateFact(game) {
    const run = ensureRunningSlot(game);
    const before = { ...run.quests.counters };
    const payload = { monsterId: 'quest-dup-fixture', key: 'fixture', rank: 'normal' };
    const first = game.world.emitQuestFact(QUEST_FACT_TYPES.MONSTER_KILLED, payload, QUEST_FACT_ORIGINS.COMBAT);
    const second = game.world.emitQuestFact(QUEST_FACT_TYPES.MONSTER_KILLED, payload, QUEST_FACT_ORIGINS.COMBAT);
    const after = { ...run.quests.counters };
    return {
        ok: first.accepted === true && second.accepted === false
            && second.reason === 'duplicate_entity'
            && after.monstersKilled === before.monstersKilled + 1,
        before,
        after,
        first,
        second,
        fact: run.quests.facts.last,
        summary: questSummary(game.world),
    };
}

async function realKill(game, prepareCombat) {
    if (typeof prepareCombat !== 'function') return { ok: false, reason: 'combat_fixture_missing' };
    const fixture = prepareCombat({ classId: 'sorceress', mode: 'empty' });
    await waitLoadingReady();
    const w = game.world;
    const run = game.app.store.get().run;
    if (!run) return { ok: false, reason: 'no_run' };
    const p = run.player;
    run.monsters = [];
    const target = w.createMonster(MONSTERS[0], p.x + 64, p.y, 1, 'normal', w.rng);
    target.speed = 0;
    target.aggroed = false;
    target.aggroRange = 0;
    target.hp = target.maxHp = 1;
    run.monsters.push(target);
    const before = { ...run.quests.counters };
    const seqBefore = run.quests.facts.seq;
    for (let i = 0; i < 14 && !target.dead; i++) {
        w.debugAttack(1, 0);
        await sleep(110);
    }
    await sleep(250);
    const after = { ...run.quests.counters };
    return {
        ok: after.monstersKilled === before.monstersKilled + 1,
        killed: target.dead === true,
        before,
        after,
        fact: run.quests.facts.last,
        seqBefore,
        seqAfter: run.quests.facts.seq,
        fixture,
    };
}

function saveRoundtrip(game) {
    const w = game.world;
    const profile = game.app.store.get().profile;
    if (!profile) return { ok: false, reason: 'no_profile' };
    const beforeQuest = JSON.parse(JSON.stringify(profile.quest));
    const save = w.flushSave(true);
    const loaded = loadJson('darkEchoProfiles', null);
    const stored = loaded && Array.isArray(loaded.slots) ? loaded.slots[w.activeSlot] : null;
    const storedQuest = stored?.quest || null;
    // saveState 由保存动作本身更新，比较业务内容时排除，避免“失败→重试成功”误判。
    const comparable = (quest) => {
        const copy = JSON.parse(JSON.stringify(quest));
        delete copy.saveState;
        return JSON.stringify(copy);
    };
    const matches = !!storedQuest && comparable(beforeQuest) === comparable(storedQuest);
    return {
        ok: save?.ok === true && matches,
        save,
        matches,
        slot: w.activeSlot,
        profileQuestVersion: beforeQuest.version,
        storedQuestVersion: storedQuest?.version || 0,
        firstClears: storedQuest?.firstClears || [],
        lastSave: w.lastSave || null,
    };
}

function ensurePlayable(game) {
    const run = ensureRunningSlot(game);
    if (game.app.store.get().area === 'camp') game.world.resumeRun();
    if (game.app.state && !game.app.state.is('playing')) game.app.state.setState('playing');
    if (game.app.store.get().screen !== 'playing') game.app.store.get().screen = 'playing';
    return run;
}

function findNearSpot(run, origin, distance, radius = 16) {
    const dirs = [
        [1, 0], [-1, 0], [0, 1], [0, -1],
        [0.7071, 0.7071], [-0.7071, 0.7071], [0.7071, -0.7071], [-0.7071, -0.7071],
    ];
    for (const [dx, dy] of dirs) {
        for (const factor of [1, 0.8, 0.6]) {
            const d = distance * factor;
            const x = origin.x + dx * d;
            const y = origin.y + dy * d;
            if (isWalkable(run.map, x, y, radius)
                && hasLineOfSight(run.map, origin.x, origin.y, x, y)) {
                return { x, y, distance: d };
            }
        }
    }
    return null;
}

/** 用真实 QuestController 创建近身交互对象，并把玩家放到可交互距离内。 */
function addInteractFixture(game, options = {}) {
    const run = ensurePlayable(game);
    const w = game.world;
    const p = run.player;
    const spot = findNearSpot(run, p, Math.max(40, Number(options.distance) || 64), 16)
        || { x: p.x + 64, y: p.y };
    const uid = `${run.runId}:main:fixture:${++interactFixtureSeq}`;
    const added = w.quests.addInteractable(run, {
        uid,
        kind: options.kind || 'echo_stone',
        role: options.role || 'main',
        ownerQuestUid: '',
        x: spot.x,
        y: spot.y,
        radius: 16,
        state: 'idle',
        available: options.available !== false,
        channelMs: Math.max(0, Number(options.channelMs) || 0),
        stepKey: options.stepKey || 'fixture',
    });
    if (added.ok) {
        const standing = findNearSpot(run, { x: spot.x, y: spot.y }, 62, 14);
        if (standing) {
            p.x = standing.x;
            p.y = standing.y;
            run.camera.x = p.x;
            run.camera.y = p.y;
        }
        w.updatePrompt(run);
        w.notify();
    }
    return {
        ok: added.ok === true,
        reason: added.reason || '',
        uid,
        x: added.target?.x || spot.x,
        y: added.target?.y || spot.y,
        playerX: p.x,
        playerY: p.y,
        distance: added.target ? Math.round(Math.hypot(added.target.x - p.x, added.target.y - p.y)) : -1,
        prompt: w.world.view.prompt,
        canPickup: w.world.view.canPickup === true,
    };
}

/**
 * 真实拒绝矩阵：远距、隔墙、面板、错误区域、首次成功、重复请求。
 * 隔墙只临时改一格地图并在同一同步动作内恢复，不改变业务状态。
 */
async function runInteractScenario(game) {
    ensurePlayable(game);
    await waitLoadingReady();
    const run = ensurePlayable(game);
    const w = game.world;
    const p = run.player;
    const saved = { x: p.x, y: p.y };
    const fixture = addInteractFixture(game);
    const result = {
        uid: fixture.uid,
        created: fixture.ok,
        distance: fixture.distance,
        groundBefore: run.groundItems.length,
        objectInGround: run.groundItems.some((g) => g.uid === fixture.uid),
    };
    const target = (run.interactables || []).find((entry) => entry.uid === fixture.uid);
    if (!target) {
        lastInteractScenario = result;
        return result;
    }
    const countersBefore = { ...run.quests.counters };
    const seqBefore = run.quests.facts.seq;

    // 1) 远距：把玩家临时移到 400px 外（只做距离校验，不改变对象状态）。
    p.x = target.x + 400;
    p.y = target.y;
    result.far = w.requestInteract('test', fixture.uid);
    p.x = saved.x;
    p.y = saved.y;

    // 2) 隔墙：站在 100px 处，临时把中点格设为墙；先确认原本可见。
    const wallStand = findNearSpot(run, { x: target.x, y: target.y }, 100, 14)
        || { x: target.x - 100, y: target.y };
    p.x = wallStand.x;
    p.y = wallStand.y;
    const mid = worldToTile((p.x + target.x) / 2, target.y);
    const midValid = mid.x > 0 && mid.y > 0 && mid.x < MAP_W - 1 && mid.y < run.map.height - 1;
    const midIndex = midValid ? mid.y * MAP_W + mid.x : -1;
    result.wallPreLos = hasLineOfSight(run.map, p.x, p.y, target.x, target.y);
    const savedTile = midValid ? run.map.tiles[midIndex] : null;
    if (midValid) run.map.tiles[midIndex] = 0;
    result.wall = w.requestInteract('test', fixture.uid);
    if (midValid) run.map.tiles[midIndex] = savedTile;
    p.x = saved.x;
    p.y = saved.y;

    // 3) 面板打开。
    w.openPanel('inventory');
    result.panel = w.requestInteract('test', fixture.uid);
    w.closePanel();

    // 4) 错误区域：真实 activityContext 读 area；恢复后继续。
    const area = w.world.area;
    w.world.area = 'camp';
    result.area = w.requestInteract('test', fixture.uid);
    w.world.area = area;

    // 5) 首次成功：只改对象状态并发一条事实。
    result.success = w.requestInteract('test', fixture.uid);
    const seqAfterSuccess = run.quests.facts.seq;
    const countersAfterSuccess = { ...run.quests.counters };
    // 6) 重复请求不重复计数、不追加事实。
    result.duplicate = w.requestInteract('test', fixture.uid);
    result.seqDelta = run.quests.facts.seq - seqAfterSuccess;
    result.counters = {
        before: countersBefore,
        afterSuccess: countersAfterSuccess,
        afterDuplicate: { ...run.quests.counters },
        deltaSuccess: countersAfterSuccess.interactionsCommitted - countersBefore.interactionsCommitted,
    };
    result.fact = run.quests.facts.last ? {
        type: run.quests.facts.last.type,
        accepted: run.quests.facts.last.accepted === true,
        reason: run.quests.facts.last.reason || '',
        targetUid: run.quests.facts.last.payload?.targetUid || '',
        stepKey: run.quests.facts.last.payload?.stepKey || '',
    } : null;
    result.object = interactableSnapshot(run).find((entry) => entry.uid === fixture.uid) || null;
    result.groundAfter = run.groundItems.length;
    result.ok = result.created
        && result.far?.reason === 'too_far'
        && result.wallPreLos === true && result.wall?.reason === 'blocked_los'
        && result.panel?.reason === 'panel_open'
        && result.area?.reason === 'wrong_area'
        && result.success?.ok === true && result.success?.committed === true
        && result.success?.fact?.accepted === true
        && result.duplicate?.ok === false
        && result.seqDelta === 0
        && result.counters.deltaSuccess === 1
        && result.groundAfter === result.groundBefore;
    // 清理测试对象；真实对象仍保留在 run 中。
    run.interactables = run.interactables.filter((entry) => entry.uid !== fixture.uid);
    lastInteractScenario = result;
    return result;
}

/** 动作返回值保持浅层标量，避免把整份任务投影经 Playwright 回传。 */
function questCompact(game) {
    const q = questProjection(game);
    const snap = floorQuestSnapshot(game.app.store.get().run, game.app.store.get().profile);
    return {
        targetCount: q.targetCount,
        state: snap.main?.state || '',
        receipts: q.receipts.length,
        pending: q.pendingCount,
        inventory: q.inventory,
        gold: q.gold,
        hp: q.potions.hp,
        saveState: q.saveState,
        killProgress: snap.side?.progress ?? -1,
        interactDone: snap.main?.steps?.[2]?.done === true,
        mode: snap.mode,
        braziers: snap.main?.steps?.[0]?.progress ?? -1,
    };
}

/** S02.3 任务/奖励的只读投影；不返回奖励物品内部对象。 */
function questProjection(game) {
    const run = game.app.store.get().run;
    const profile = game.app.store.get().profile;
    const quest = profile?.quest || null;
    const stack = profile?.stackInventory ? { ...profile.stackInventory } : {};
    return {
        runId: run?.runId || '',
        targetCount: run?.quests?.targets?.length || 0,
        targets: targetSnapshot(run),
        receipts: quest ? quest.receipts.slice(-5) : [],
        pending: pendingSnapshot(profile),
        pendingCount: quest?.pending?.length || 0,
        saveState: quest?.saveState || 'none',
        gold: profile?.gold || 0,
        potions: { hp: profile?.potions?.hp || 0, mp: profile?.potions?.mp || 0 },
        inventory: profile?.inventory?.length || 0,
        stack,
        lastSave: game.world.lastSave || null,
    };
}

/**
 * 真实击杀推进：优先选择本层真实生成的普通怪，站到攻击范围内后走死亡结算。
 * 只把教学限制和目标血量作为测试前态，不直接改任务进度/奖励。
 */
async function questKill(game, args = {}) {
    await waitLoadingReady();
    const w = game.world;
    const profile = game.app.store.get().profile;
    const run = ensurePlayable(game);
    if (!profile || !run) return { ok: false, reason: 'no_run' };
    // 新角色教学会限制普通攻击；此夹具只验证任务击杀，关闭教学限制。
    if (profile.tutorial) profile.tutorial = null;
    const p = run.player;
    // 测试前态：让本层怪物不主动围攻，避免读条期间玩家死亡干扰计数验证。
    for (const m of run.monsters) {
        m.aggroed = false;
        m.aggroRange = 0;
        m.speed = 0;
        m.attackTimer = 1e9;
    }
    // 夹具清理普通怪，避免包夹/遮挡让测试弹道打偏；Boss 保留但不主动攻击。
    run.monsters = run.monsters.filter((m) => m.isBoss);
    const count = Math.max(1, Math.min(5, Math.round(Number(args.count) || 1)));
    const kills = [];
    const offsets = [
        [56, 0], [-56, 0], [0, 56], [0, -56],
        [42, 42], [-42, 42], [42, -42], [-42, -42],
    ];
    for (let i = 0; i < count; i++) {
        let spot = null;
        for (const [dx, dy] of offsets) {
            const x = p.x + dx;
            const y = p.y + dy;
            if (isWalkable(run.map, x, y, 14) && hasLineOfSight(run.map, p.x, p.y, x, y)) {
                spot = { x, y };
                break;
            }
        }
        if (!spot) spot = { x: p.x + 40, y: p.y };
        // 用真实 createMonster 生成普通怪，再走真实伤害/死亡/事实路径。
        const target = w.createMonster(MONSTERS[0], spot.x, spot.y, run.depth, 'normal', w.rng);
        target.aggroed = false;
        target.aggroRange = 0;
        target.speed = 0;
        target.attackTimer = 1e9;
        target.hp = target.maxHp = 1;
        run.monsters.push(target);
        p.attackCd = 0;
        const dx = target.x - p.x;
        const dy = target.y - p.y;
        const len = Math.hypot(dx, dy) || 1;
        for (let k = 0; k < 16 && !target.dead; k++) {
            w.debugAttack(dx / len, dy / len);
            await sleep(110);
        }
        await sleep(120);
        kills.push({
            killed: target.dead === true,
            key: target.key || '',
            target: targetSnapshot(run)[0] || null,
        });
    }
    lastQuestKill = {
        ok: kills.every((entry) => entry.killed),
        count,
        kills: kills.map((entry) => ({ killed: entry.killed, key: entry.key })),
        quest: questCompact(game),
    };
    return lastQuestKill;
}

/** 与任务实例的真实回响刻石交互；站位只是测试前态。 */
function questInteract(game) {
    const w = game.world;
    const run = ensurePlayable(game);
    const target = run?.quests?.targets?.[0];
    const step = target?.steps?.find((entry) => entry.type === QUEST_FACT_TYPES.INTERACT_COMMITTED);
    if (!target || !step) return { ok: false, reason: 'no_target', quest: questProjection(game) };
    const object = (run.interactables || []).find((entry) => entry.uid === step.targetUid);
    if (!object) return { ok: false, reason: 'no_object', quest: questProjection(game) };
    const stand = findNearSpot(run, object, 70, 14) || findNearSpot(run, object, 100, 14);
    if (stand) {
        run.player.x = stand.x;
        run.player.y = stand.y;
        run.camera.x = stand.x;
        run.camera.y = stand.y;
    }
    w.updatePrompt(run);
    let result = null;
    try {
        result = w.requestInteract('test', object.uid);
    } catch (error) {
        // 诊断可见：异常不吞，输出到浏览器控制台并保留失败结果。
        console.error('[quest.interact]', error?.stack || String(error));
        lastQuestInteract = {
            ok: false,
            reason: 'exception',
            errorName: error?.name || '',
            errorMessage: String(error?.message || '').slice(0, 200),
            quest: questCompact(game),
        };
        return lastQuestInteract;
    }
    lastQuestInteract = {
        ok: result?.ok === true,
        result: result ? {
            ok: result.ok === true,
            reason: result.reason || '',
            targetUid: result.targetUid || '',
            kind: result.kind || '',
        } : null,
        quest: questCompact(game),
    };
    return lastQuestInteract;
}

/* ------------------------------------------------------------------ */
/* S03：第 1 层主线/支线/通关的只读投影与真实动作                      */
/* ------------------------------------------------------------------ */

let lastFloorAction = { action: '', ok: false, reason: '' };
let lastCampAction = { action: '', ok: false, reason: '' };
let lastS05Samples = null;
let lastCampFreeze = null;
let lastCampTouch = null;
let lastS07 = { action: '', ok: false, reason: '' };
let lastS08 = { classes: null, systems: null, samples: null };
let lastS08Regression = null;

function campStateCompact(game) {
    const state = game.app.store.get();
    const run = state.run;
    const profile = state.profile;
    const camp = state.camp;
    const floor = run ? floorQuestSnapshot(run, profile) : null;
    const validation = camp ? validateCampLayout(camp.map) : null;
    return {
        area: state.area || '',
        screen: state.screen || '',
        panel: state.ui?.openPanel || '',
        campLoaded: !!camp,
        campX: camp ? Math.round(camp.player.x) : 0,
        campY: camp ? Math.round(camp.player.y) : 0,
        nearStation: camp?.nearStation || '',
        layoutOk: validation ? validation.ok === true : false,
        stationCount: validation?.stationCount || 0,
        prompt: state.view?.prompt || '',
        canPickup: state.view?.canPickup === true,
        runId: run?.runId || '',
        runPresent: !!run,
        seed: run?.seed || 0,
        depth: run?.depth || 0,
        startTime: run?.startTime || 0,
        clockMs: Math.round(run?.clockMs || 0),
        hp: run ? Math.round(run.player.hp) : 0,
        mana: run ? Math.round(run.player.mana) : 0,
        maxHp: run ? Math.round(run.stats.maxLife) : 0,
        maxMana: run ? Math.round(run.stats.maxMana) : 0,
        bossHp: run?.boss && !run.boss.dead ? Math.round(run.boss.hp) : 0,
        bossMaxHp: run?.boss ? Math.round(run.boss.maxHp) : 0,
        bossId: run?.boss?.id || '',
        attackCd: run ? Math.round(run.player.attackCd || 0) : 0,
        worldTime: Math.round(game.world.time || 0),
        monsters: run ? run.monsters.filter((m) => !m.dead).length : 0,
        groundItems: run ? run.groundItems.length : 0,
        interactables: run?.interactables?.length || 0,
        factSeq: run?.quests?.facts?.seq || 0,
        interactions: run?.quests?.counters?.interactionsCommitted || 0,
        monstersKilled: run?.quests?.counters?.monstersKilled || 0,
        mainState: floor?.main?.state || '',
        braziers: floor?.main?.steps?.[0]?.progress ?? -1,
        bossDone: floor?.main?.steps?.[1]?.done === true,
        finalDone: floor?.main?.steps?.[2]?.done === true,
        sideProgress: floor?.side?.progress ?? -1,
        sideState: floor?.side?.state || '',
        cleared: floor?.cleared === true,
        pending: profile?.quest?.pending?.length || 0,
        gold: profile?.gold || 0,
        potionsHp: profile?.potions?.hp || 0,
        potionsMp: profile?.potions?.mp || 0,
        selectedDepth: profile?.selectedDepth || 0,
        maxDepth: profile?.maxDepth || 0,
        deaths: profile?.deaths || 0,
        inventory: profile?.inventory?.length || 0,
    };
}

function campEnterReal(game, source = 'test') {
    const w = game.world;
    const result = w.enterCamp(source);
    const state = campStateCompact(game);
    lastCampAction = {
        action: `enter:${source}`,
        ok: result.ok === true,
        reason: result.reason || '',
        depth: state.depth,
        runId: state.runId,
    };
    return { ...lastCampAction, state };
}

function campStand(game, stationId) {
    const w = game.world;
    const state = game.app.store.get();
    const camp = state.camp;
    if (!camp) return false;
    const station = campStationById(camp.map, stationId)
        || nearestCampStation(camp.map, camp.player.x, camp.player.y, 999)?.station;
    if (!station) return false;
    const offsets = [[0, 84], [84, 0], [-84, 0], [0, -84], [64, 64], [-64, 64], [64, -64], [-64, -64]];
    let spot = null;
    for (const [dx, dy] of offsets) {
        const x = station.x + dx;
        const y = station.y + dy;
        if (isCampWalkable(camp.map, x, y, camp.player.radius)) { spot = { x, y }; break; }
    }
    if (!spot) return false;
    camp.player.x = spot.x;
    camp.player.y = spot.y;
    camp.camera.x = spot.x;
    camp.camera.y = spot.y;
    // 用真实营地更新刷新 nearStation/prompt；没有输入时不移动。
    w.testMove = null;
    w.updateCamp(16);
    return true;
}

async function campWalk(game, args = {}) {
    const w = game.world;
    let camp = game.app.store.get().camp;
    if (!camp) campEnterReal(game, 'test');
    camp = game.app.store.get().camp;
    if (!camp) return { ok: false, reason: 'no_camp' };
    await waitLoadingReady();
    const before = { x: Math.round(camp.player.x), y: Math.round(camp.player.y) };
    let dx = Number(args.dx);
    let dy = Number(args.dy);
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) { dx = 0; dy = -1; }
    const len = Math.hypot(dx, dy) || 1;
    const ms = Math.max(80, Math.min(1600, Math.round(Number(args.ms) || 280)));
    w.testMove = { x: dx / len, y: dy / len };
    await sleep(ms);
    w.testMove = null;
    w.updateCamp(16);
    const after = { x: Math.round(camp.player.x), y: Math.round(camp.player.y) };
    const moved = Math.hypot(after.x - before.x, after.y - before.y);
    lastCampAction = {
        action: 'walk',
        ok: moved > 2,
        reason: moved > 2 ? '' : 'not_moved',
        before,
        after,
        moved: Math.round(moved),
        walkable: isCampWalkable(camp.map, camp.player.x, camp.player.y, camp.player.radius),
    };
    return lastCampAction;
}

function campInteractReal(game, stationId) {
    const w = game.world;
    if (game.app.store.get().area !== 'camp') campEnterReal(game, 'test');
    const stood = campStand(game, stationId);
    const result = stood ? w.campInteract(stationId) : { ok: false, reason: 'no_spot' };
    const state = campStateCompact(game);
    lastCampAction = {
        action: `station:${stationId}`,
        ok: result.ok === true,
        reason: result.reason || '',
        panel: result.panel || '',
        tab: result.tab || '',
        station: result.station || stationId,
        near: state.nearStation,
    };
    return { ...lastCampAction, state };
}

function campCloseReal(game) {
    const w = game.world;
    w.closePanel();
    const state = campStateCompact(game);
    lastCampAction = {
        action: 'close',
        ok: state.area === 'camp' && !state.panel,
        reason: state.panel || '',
    };
    return { ...lastCampAction, state };
}

function campTapReal(game, stationId) {
    const state = game.app.store.get();
    const camp = state.camp;
    const station = camp ? campStationById(camp.map, stationId) : null;
    if (!camp || !station) return { ok: false, reason: 'no_station' };
    const result = game.world.campTapWorld(station.x, station.y);
    lastCampAction = {
        action: `tap:${stationId}`,
        ok: result.ok === true,
        reason: result.reason || '',
        panel: result.panel || '',
        tab: result.tab || '',
    };
    return { ...lastCampAction, state: campStateCompact(game) };
}

async function campDeathReal(game) {
    const w = game.world;
    let run = game.app.store.get().run;
    if (!run || game.app.store.get().area !== 'dungeon') {
        w.enterDungeon(1);
        run = game.app.store.get().run;
    }
    await waitLoadingReady();
    if (!run) return { ok: false, reason: 'no_run' };
    const before = campStateCompact(game);
    const profile = game.app.store.get().profile;
    const equipmentBefore = Object.values(profile?.equipment || {}).filter(Boolean).length;
    const stashBefore = profile?.stash?.length || 0;
    w.playerDeath(run);
    const after = campStateCompact(game);
    const equipmentAfter = Object.values(profile?.equipment || {}).filter(Boolean).length;
    const stashAfter = profile?.stash?.length || 0;
    const expectedLoss = Math.floor(before.gold * TUNING.economy.deathGoldLoss);
    const loss = before.gold - after.gold;
    lastCampAction = {
        action: 'death',
        ok: after.screen === 'dead',
        reason: after.screen,
        runId: before.runId,
        goldBefore: before.gold,
        goldAfter: after.gold,
        goldLost: loss,
        expectedLoss,
        lossOk: loss === expectedLoss,
        deaths: after.deaths,
        deathsDelta: after.deaths - before.deaths,
        maxDepth: game.app.store.get().profile?.maxDepth || 0,
        maxDepthKept: (game.app.store.get().profile?.maxDepth || 0) >= before.maxDepth,
        inventory: after.inventory,
        inventoryKept: after.inventory === before.inventory,
        equipmentBefore,
        equipmentAfter,
        equipmentKept: equipmentAfter === equipmentBefore,
        stashBefore,
        stashAfter,
        stashKept: stashAfter === stashBefore,
        levelKept: (game.app.store.get().profile?.level || 0) > 0,
        sideState: after.sideState,
        runPresent: after.runPresent,
    };
    return { ...lastCampAction, before, after };
}

function campReviveReal(game) {
    const w = game.world;
    w.reviveToCamp();
    const state = campStateCompact(game);
    lastCampAction = {
        action: 'revive',
        ok: state.area === 'camp' && state.screen === 'camp' && !state.runPresent
            && !state.panel && state.layoutOk === true,
        reason: state.screen,
        depth: state.depth,
        gold: state.gold,
        deaths: state.deaths,
        maxDepth: state.maxDepth,
        inventory: state.inventory,
    };
    return { ...lastCampAction, state };
}

function campDropReal(game) {
    const w = game.world;
    // 先确保存在一个挂起远征，才能证明营地丢物不写 run.groundItems。
    if (!game.app.store.get().run) {
        w.enterDungeon(1);
        w.enterCamp('panel');
    } else if (game.app.store.get().area !== 'camp') {
        campEnterReal(game, 'test');
    }
    const profile = game.app.store.get().profile;
    if (!profile?.inventory?.length) w.debugEquipItem();
    const item = profile?.inventory?.[profile.inventory.length - 1];
    const run = game.app.store.get().run;
    const groundBefore = run ? run.groundItems.length : 0;
    w.dropItem(item?.id);
    const groundAfter = run ? run.groundItems.length : 0;
    lastCampAction = {
        action: 'drop',
        ok: groundBefore === groundAfter && !!item && profile.inventory.some((entry) => entry.id === item.id),
        reason: 'camp_drop_blocked',
        groundBefore,
        groundAfter,
        itemStill: !!item && profile.inventory.some((entry) => entry.id === item.id),
        area: game.app.store.get().area,
    };
    return lastCampAction;
}

/** S05 动作回传的浅层状态；避免把整份投影经 Playwright 回传。 */
function gameSelfTestState(game) {
    const state = game.app.store.get();
    const run = state.run;
    const profile = state.profile;
    const snap = floorQuestSnapshot(run, profile);
    const sides = (snap.sides || []).map((side) => ({
        uid: side.uid,
        templateId: side.templateId,
        title: side.title,
        state: side.state,
        active: side.accepted,
        progress: side.progress,
        required: side.required,
        done: side.done,
        rewardState: side.rewardState,
        dangerous: side.dangerous === true,
        failed: side.failed === true,
        failureReason: side.failureReason || '',
        timerRunning: side.timer?.running === true,
        timerRemainingMs: side.timer?.remainingMs ?? 0,
        timerStarted: side.timer?.started === true,
    }));
    return {
        area: state.area || '',
        screen: state.screen || '',
        depth: snap.depth,
        mode: snap.mode,
        chapterId: snap.chapter?.id || 0,
        seals: snap.seals || {},
        sides,
        sideAccepted: run?.quests?.sideAccepted || 0,
        pending: profile?.quest?.pending?.length || 0,
        gold: profile?.gold || 0,
        receipts: profile?.quest?.receipts?.length || 0,
        stats: run?.quests?.stats ? {
            kills: run.quests.stats.kills.total,
            rooms: run.quests.stats.rooms.length,
            roomsNonBoss: run.quests.stats.roomsNonBoss,
            picks: run.quests.stats.itemsPicked,
            questPicks: { ...run.quests.stats.questPicked },
            deaths: run.quests.stats.deaths,
        } : null,
    };
}

function floorCompact(game) {
    const run = game.app.store.get().run;
    const profile = game.app.store.get().profile;
    const snap = floorQuestSnapshot(run, profile);
    const objects = run?.interactables || [];
    const main = snap.main;
    return {
        mode: snap.mode,
        depth: snap.depth,
        mainActive: snap.mainActive === true,
        mainState: main?.state || '',
        mainRewardState: main?.rewardState || '',
        mainComplete: main?.complete === true,
        braziers: main?.steps?.[0]?.progress ?? -1,
        brazierRequired: main?.steps?.[0]?.required ?? -1,
        braziersDone: main?.steps?.[0]?.done === true,
        bossDone: main?.steps?.[1]?.done === true,
        finalDone: main?.steps?.[2]?.done === true,
        finalLocked: main?.steps?.[2]?.locked === true,
        sideState: snap.side?.state || '',
        sideProgress: snap.side?.progress ?? -1,
        sideRequired: snap.side?.required ?? -1,
        sideDone: snap.side?.done === true,
        cleared: snap.cleared === true,
        exitActive: snap.exitActive === true,
        objects: objects.length,
        availableObjects: objects.filter((entry) => entry.available === true).length,
        pending: profile?.quest?.pending?.length || 0,
        receipts: profile?.quest?.receipts?.length || 0,
        mainReceipts: (profile?.quest?.receipts || []).filter((key) => key === mainReceiptKey(snap.depth)).length,
        sideReceipts: (profile?.quest?.receipts || []).filter((key) => String(key).indexOf(`side:d${snap.depth}:`) === 0).length,
        firstClears: profile?.quest?.firstClears?.slice() || [],
        firstClearCount: profile?.quest?.firstClears?.length || 0,
        potionsFull: (profile?.potions?.hp || 0) >= TUNING.economy.maxPotions,
        inventoryFull: (profile?.inventory?.length || 0) >= 50,
        lastClaimOk: lastQuestClaim?.ok === true,
        lastClaimReason: lastQuestClaim?.reason || '',
        echoStacks: profile?.quest?.echo?.stacks || 0,
        maxDepth: profile?.maxDepth || 0,
        gold: profile?.gold || 0,
        potions: { hp: profile?.potions?.hp || 0, mp: profile?.potions?.mp || 0 },
        inventory: profile?.inventory?.length || 0,
        saveState: profile?.quest?.saveState || 'none',
        tutorialStep: profile?.tutorial?.step || 'none',
        lastAction: lastFloorAction.action || '',
        lastOk: lastFloorAction.ok === true,
        lastReason: lastFloorAction.reason || '',
        lastDepth: lastFloorAction.depth ?? -1,
        lastFirstClear: lastFloorAction.firstClear === true,
        lastEntered: lastFloorAction.entered === true,
        lastSideState: lastFloorAction.sideState || '',
        lastFar: lastFloorAction.far || '',
        lastLocked: lastFloorAction.locked || '',
        lastRepeat: lastFloorAction.repeat || '',
        lastBossExitActive: lastFloorAction.bossExitActive === true,
        lastRewardGranted: lastFloorAction.rewardGranted === true,
    };
}

function floorObjectForStep(run, key) {
    const main = findMainTarget(run);
    const step = (main?.steps || []).find((entry) => entry.key === key);
    if (!step?.targetUid) return null;
    return (run.interactables || []).find((entry) => entry.uid === step.targetUid) || null;
}

function standNearObject(game, object) {
    const run = game.app.store.get().run;
    if (!run || !object) return false;
    const stand = findNearSpot(run, object, 70, 14) || findNearSpot(run, object, 100, 14);
    if (!stand) return false;
    run.player.x = stand.x;
    run.player.y = stand.y;
    run.camera.x = stand.x;
    run.camera.y = stand.y;
    game.world.updatePrompt(run);
    game.world.notify();
    return true;
}

/** 真实 Boss 死亡路径：测试只把 Boss 血量压到 1，再走既有伤害/掉落/Boss 结算。 */
async function floorBossKill(game) {
    await waitLoadingReady();
    const w = game.world;
    const run = ensurePlayable(game);
    const boss = run?.monsters?.find((entry) => entry.isBoss && !entry.dead) || run?.boss;
    if (!boss || boss.dead) {
        lastFloorAction = { action: 'boss.kill', ok: false, reason: 'no_boss', depth: run?.depth ?? -1 };
        return lastFloorAction;
    }
    boss.hp = 1;
    boss.aggroed = false;
    boss.attackTimer = 1e9;
    w.damageMonster(run, boss, [{ amount: 99999, element: 'physical' }], { source: 'test' });
    await sleep(160);
    lastFloorAction = {
        action: 'boss.kill',
        ok: boss.dead === true,
        reason: boss.dead ? '' : 'boss_alive',
        depth: run.depth,
        bossExitActive: run.exitActive === true,
    };
    return lastFloorAction;
}

async function floorSideKill(game, targetCount = 1) {
    await waitLoadingReady();
    const run = ensurePlayable(game);
    const side = findSideTarget(run);
    if (!side) {
        lastFloorAction = { action: 'side.kill', ok: false, reason: 'no_side', depth: run?.depth ?? -1 };
        return lastFloorAction;
    }
    const remaining = Math.max(1, side.steps[0].required - side.steps[0].progress);
    const wanted = Math.max(1, Math.min(8, Math.round(Number(targetCount) || remaining)));
    // 复用真实击杀夹具；每次最多 5 只，分轮补齐。
    let killed = 0;
    let guard = 0;
    while (killed < wanted && guard < 4) {
        const chunk = Math.min(5, wanted - killed);
        const result = await questKill(game, { count: chunk });
        killed += result.kills.filter((entry) => entry.killed).length;
        guard++;
        if (!result.ok && !result.kills.some((entry) => entry.killed)) break;
    }
    const after = findSideTarget(ensurePlayable(game));
    lastFloorAction = {
        action: 'side.kill',
        ok: after?.state === 'completed',
        reason: after?.state || 'no_side',
        depth: run.depth,
        sideProgress: after?.steps?.[0]?.progress ?? -1,
        sideRequired: after?.steps?.[0]?.required ?? -1,
    };
    return lastFloorAction;
}

/** 可控保存失败：只覆盖 Storage.prototype.setItem，5 秒后自动恢复。 */
function setSaveFailure(on) {
    const proto = typeof Storage !== 'undefined' ? Storage.prototype : null;
    if (!proto) return { ok: false, reason: 'no_storage' };
    if (on) {
        if (!saveFailWindow) {
            const original = proto.setItem;
            saveFailWindow = {
                proto,
                original,
                timer: setTimeout(() => setSaveFailure(false), 5000),
            };
            proto.setItem = function failingSetItem() {
                throw new DOMException('simulated_quota', 'QuotaExceededError');
            };
        }
        return { ok: true, on: true };
    }
    if (saveFailWindow) {
        clearTimeout(saveFailWindow.timer);
        saveFailWindow.proto.setItem = saveFailWindow.original;
        saveFailWindow = null;
    }
    return { ok: true, on: false };
}

function domRect(selector) {
    if (typeof document === 'undefined') return null;
    const node = document.querySelector(selector);
    if (!node) return null;
    const rect = node.getBoundingClientRect();
    return {
        left: Math.round(rect.left),
        top: Math.round(rect.top),
        right: Math.round(rect.right),
        bottom: Math.round(rect.bottom),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
    };
}

function rectOverlap(a, b) {
    if (!a || !b || !a.width || !b.width) return false;
    return !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom);
}

function shown(selector) {
    if (typeof document === 'undefined') return false;
    const node = document.querySelector(selector);
    if (!node || !node.classList.contains('is-visible')) return false;
    const style = typeof getComputedStyle === 'function' ? getComputedStyle(node) : null;
    return !(style && (style.display === 'none' || style.visibility === 'hidden'));
}

function s06UiSnapshot(game) {
    const state = game.app.store.get();
    const voice = domRect('#de-voice');
    const campNext = domRect('#de-camp-next');
    const questBtn = domRect('[data-ui-id="hud.questBtn"]');
    const voiceClose = domRect('[data-ui-id="hud.voiceClose"]');
    const campNextBtn = domRect('[data-ui-id="camp.nextBtn"]');
    const codexBack = domRect('[data-ui-id="codex.backBtn"]');
    const deathBtn = domRect('[data-ui-id="death.adviceBtn"]');
    return {
        area: state.area || '',
        panel: state.ui?.openPanel || '',
        voiceVisible: shown('#de-voice'),
        voiceKey: document.querySelector('#de-voice')?.dataset?.voiceKey || '',
        voiceRect: voice,
        voiceClose: voiceClose ? { width: voiceClose.width, height: voiceClose.height } : null,
        questPanel: !!document.querySelector('[data-ui-id="panel.quest"]'),
        questChapterNodes: document.querySelectorAll('[data-ui-id^="quest.chapterNode."]').length,
        questSealSlots: document.querySelectorAll('[data-ui-id="panel.quest"] .de-seal-slot').length,
        questRewardCells: document.querySelectorAll('[data-ui-id^="quest.reward."]').length,
        questMainTask: !!document.querySelector('[data-ui-id="quest.main"]'),
        questSideTasks: document.querySelectorAll('[data-ui-id^="quest.side."]').length,
        questPendingRows: document.querySelectorAll('[data-ui-id^="quest.pending."]').length,
        claimFeedback: document.querySelector('[data-ui-id="quest.claimFeedback"]')?.textContent || '',
        questBtn: questBtn ? { width: questBtn.width, height: questBtn.height } : null,
        codexPanel: !!document.querySelector('[data-ui-id="panel.codex"]'),
        codexTabs: document.querySelectorAll('[data-ui-id^="codex.tab."]').length,
        codexRows: document.querySelectorAll('[data-ui-id^="codex.row."]').length,
        codexPage: Number(document.querySelector('[data-ui-id="codex.page"]')?.dataset?.page ?? -1),
        codexPager: !!document.querySelector('[data-ui-id="codex.pageLabel"]'),
        codexBack: codexBack ? { width: codexBack.width, height: codexBack.height } : null,
        campNextVisible: shown('#de-camp-next'),
        campNextTitle: document.querySelector('#de-camp-next-title')?.textContent || '',
        campNextBtn: campNextBtn ? { width: campNextBtn.width, height: campNextBtn.height } : null,
        campGuideBtn: domRect('[data-ui-id="camp.guideBtn"]'),
        deathVisible: shown('#de-death'),
        deathAdvice: document.querySelector('#de-death-advice')?.textContent || '',
        deathAdviceBtn: deathBtn ? { width: deathBtn.width, height: deathBtn.height } : null,
        hasRewardCells: document.querySelectorAll('[data-ui-id^="quest.reward."]').length > 0,
        questBtn44: !!questBtn && questBtn.width >= 44 && questBtn.height >= 44,
        voiceClose44: !!voiceClose && voiceClose.width >= 44 && voiceClose.height >= 44,
        voiceCloseHitSelf: (() => {
            const btn = document.querySelector('[data-ui-id="hud.voiceClose"]');
            if (!btn) return false;
            const r = btn.getBoundingClientRect();
            const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
            return !!hit && (hit === btn || btn.contains(hit));
        })(),
        campNextHitSelf: (() => {
            const btn = document.querySelector('#de-camp-next-btn');
            if (!btn) return false;
            const r = btn.getBoundingClientRect();
            const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
            return !!hit && (hit === btn || btn.contains(hit));
        })(),
        campNext44: !!campNextBtn && campNextBtn.width >= 44 && campNextBtn.height >= 44,
        codexBack44: !!codexBack && codexBack.width >= 44 && codexBack.height >= 44,
        deathBtn44: !!deathBtn && deathBtn.width >= 44 && deathBtn.height >= 44,
        touch44: {
            questBtn: !!questBtn && questBtn.width >= 44 && questBtn.height >= 44,
            voiceClose: !!voiceClose && voiceClose.width >= 44 && voiceClose.height >= 44,
            campNext: !!campNextBtn && campNextBtn.width >= 44 && campNextBtn.height >= 44,
            codexBack: !!codexBack && codexBack.width >= 44 && codexBack.height >= 44,
            deathAdvice: !!deathBtn && deathBtn.width >= 44 && deathBtn.height >= 44,
        },
    };
}

function s06LayoutSnapshot() {
    const voice = domRect('#de-voice');
    const campNext = domRect('#de-camp-next');
    const targets = {
        questCard: domRect('#de-quest-card'),
        skillBar: domRect('.de-skillbar'),
        orbs: domRect('.de-orbs'),
        xpBar: domRect('.de-xpbar'),
        mobileBars: domRect('.de-mobile-bars'),
        radar: domRect('[data-ui-id="hud.radar"]'),
        pickup: domRect('#de-pickup-btn'),
        movePad: domRect('#de-move-pad'),
        joystick: domRect('#de-move-zone'),
        aim: domRect('#de-aim-zone'),
        mobileSkills: domRect('#de-mobile-skills'),
        mobilePotions: domRect('.de-mobile-potions'),
        banner: domRect('#de-camp-banner'),
    };
    const overlaps = (rect) => Object.entries(targets)
        .filter(([, target]) => rectOverlap(rect, target))
        .map(([key]) => key);
    const voiceOverlaps = voice ? overlaps(voice) : [];
    const campNextOverlaps = campNext ? overlaps(campNext) : [];
    return {
        voiceVisible: shown('#de-voice'),
        voice: voice ? { ...voice, overlaps: voiceOverlaps } : null,
        voiceOverlaps: voiceOverlaps.length,
        campNextVisible: shown('#de-camp-next'),
        campNext: campNext ? { ...campNext, overlaps: campNextOverlaps } : null,
        campNextOverlaps: campNextOverlaps.length,
        viewport: {
            width: typeof window !== 'undefined' ? window.innerWidth : 0,
            height: typeof window !== 'undefined' ? window.innerHeight : 0,
        },
    };
}

export function createQuestSystemsTestContract(getGame, deps = {}) {
    const prepareCombat = deps.prepareCombat;
    return {
        observations: {
            'quest.summary': () => questSummary(getGame().world),
            'quest.migration': () => lastMigration || { ok: false, reason: 'not_run' },
            // 事实信封只做浅层投影，保留诊断所需字段，不回传完整 payload/对象。
            'quest.facts.last': () => {
                const run = getGame().app.store.get().run;
                const fact = run?.quests?.facts?.last;
                if (!fact) return null;
                const payload = fact.payload || {};
                return {
                    v: fact.v,
                    type: fact.type,
                    runId: fact.runId,
                    depth: fact.depth,
                    seq: fact.seq,
                    tMs: fact.tMs,
                    origin: fact.origin,
                    accepted: fact.accepted === true,
                    reason: fact.reason || '',
                    monsterId: payload.monsterId || '',
                    bossId: payload.bossId || '',
                    itemId: payload.itemId || '',
                    key: payload.key || '',
                    rank: payload.rank || '',
                    tutorial: payload.tutorial === true,
                };
            },
            'quest.save.last': () => getGame().world.lastSave || null,
            'quest.interactables': () => {
                const run = getGame().app.store.get().run;
                if (!run) return [];
                return interactableSnapshot(run, run.player);
            },
            'quest.interact.checks': () => {
                const g = getGame();
                const run = g.app.store.get().run;
                const w = g.world;
                const s = lastInteractScenario;
                return {
                    objects: run?.interactables?.length || 0,
                    firstUid: run?.interactables?.[0]?.uid || '',
                    firstState: run?.interactables?.[0]?.state || '',
                    committed: run?.quests?.counters?.interactionsCommitted || 0,
                    prompt: w.world.view.prompt || '',
                    canPickup: w.world.view.canPickup === true,
                    lastOk: lastInteract?.ok === true,
                    lastReason: lastInteract?.reason || '',
                    lastKind: lastInteract?.kind || '',
                    far: s?.far?.reason || '',
                    wall: s?.wall?.reason || '',
                    wallPreLos: s?.wallPreLos === true,
                    panel: s?.panel?.reason || '',
                    area: s?.area?.reason || '',
                    successOk: s?.success?.ok === true && s?.success?.committed === true,
                    successFact: s?.success?.fact?.accepted === true,
                    duplicate: s?.duplicate?.reason || '',
                    seqDelta: Number.isFinite(s?.seqDelta) ? s.seqDelta : -1,
                    counterDelta: s?.counters?.deltaSuccess ?? -1,
                    objectInGround: s?.objectInGround === true,
                    cleanupOk: s?.groundAfter === s?.groundBefore,
                    scenarioOk: s?.ok === true,
                };
            },
            'quest.legacy.checks': () => {
                const run = getGame().app.store.get().run;
                return {
                    portalKind: lastPortal?.resultKind || '',
                    portalReason: lastPortal?.resultReason || '',
                    entered: lastPortal?.entered === true,
                    depthBefore: lastPortal?.depthBefore ?? -1,
                    depthAfter: lastPortal?.depthAfter ?? -1,
                    objects: run?.interactables?.length || 0,
                };
            },
            'quest.regression': () => regression || { assertions: 0, failures: -1, failedCases: 'not_run' },
            'quest.counters': () => {
                const run = getGame().app.store.get().run;
                return run?.quests ? { ...run.quests.counters, factSeq: run.quests.facts.seq, processedSeq: run.quests.facts.processed, duplicates: run.quests.facts.duplicates } : null;
            },
            // S02.3：最小任务实例、凭据与待领取的只读投影。
            'quest.quests': () => questProjection(getGame()),
            'quest.questChecks': () => {
                const g = getGame();
                const run = g.app.store.get().run;
                const profile = g.app.store.get().profile;
                const snap = floorQuestSnapshot(run, profile);
                const main = snap.main;
                return {
                    targetCount: run?.quests?.targets?.length || 0,
                    state: main?.state || '',
                    template: main ? main.title : '',
                    spawned: snap.side?.required ?? -1,
                    braziers: main?.steps?.[0]?.progress ?? -1,
                    brazierRequired: main?.steps?.[0]?.required ?? -1,
                    bossDone: main?.steps?.[1]?.done === true,
                    finalDone: main?.steps?.[2]?.done === true,
                    sideState: snap.side?.state || '',
                    killProgress: snap.side?.progress ?? -1,
                    killRequired: snap.side?.required ?? -1,
                    killDone: snap.side?.done === true,
                    interactDone: main?.steps?.[2]?.done === true,
                    rewardState: main?.rewardState || '',
                    receipts: profile?.quest?.receipts?.length || 0,
                    pending: profile?.quest?.pending?.length || 0,
                    saveState: profile?.quest?.saveState || 'none',
                    gold: profile?.gold || 0,
                    hp: profile?.potions?.hp || 0,
                    inventory: profile?.inventory?.length || 0,
                    lastKillOk: lastQuestKill?.ok === true,
                    lastInteractOk: lastQuestInteract?.ok === true,
                    lastInteractError: lastQuestInteract?.errorMessage || '',
                    lastClaimOk: lastQuestClaim?.ok === true,
                    lastClaimReason: lastQuestClaim?.reason || '',
                    reenterState: lastQuestReenter?.state || '',
                    reenterReceipts: lastQuestReenter?.receipts ?? -1,
                    reenterGold: lastQuestReenter?.gold ?? -1,
                    saveWindow: !!saveFailWindow,
                };
            },
            'quest.floor.state': () => floorCompact(getGame()),
            'quest.floor.last': () => ({ ...lastFloorAction }),
            /* S05：章节、八种支线、并行/回填/放弃/失效与奖励的紧凑投影。 */
            'quest.s05.state': () => {
                const g = getGame();
                const state = g.app.store.get();
                const run = state.run;
                const profile = state.profile;
                const snap = floorQuestSnapshot(run, profile);
                const sides = snap.sides || [];
                const chapter = chapterForDepth(run?.depth || 0);
                return {
                    depth: snap.depth,
                    mode: snap.mode,
                    chapterId: chapter?.id || 0,
                    chapterName: chapter?.name || '',
                    chapterEnd: isChapterEndDepth(run?.depth || 0),
                    mainTitle: snap.main?.title || '',
                    mainActive: snap.mainActive === true,
                    mainSteps: (snap.main?.steps || []).map((step) => `${step.progress}/${step.required}${step.done ? '✓' : ''}`),
                    clears: profile?.quest?.firstClears?.slice() || [],
                    seals: snap.seals || {},
                    chapterRewardState: snap.chapter?.chapterRewardState || 'none',
                    echoBonus: run?.echoBonus || 0,
                    echoStacks: profile?.quest?.echo?.stacks || 0,
                    sideCount: sides.length,
                    acceptedSides: snap.acceptedSides || 0,
                    sides: sides.map((side) => ({
                        uid: side.uid,
                        templateId: side.templateId,
                        title: side.title,
                        lightweight: side.lightweight,
                        state: side.state,
                        active: side.accepted,
                        autoAccepted: side.autoAccepted,
                        backfill: side.backfill,
                        progress: side.progress,
                        required: side.required,
                        done: side.done,
                        rewardState: side.rewardState,
                    })),
                    offers: sides.filter((side) => side.offered).length,
                    abandoned: sides.filter((side) => side.abandoned).length,
                    expired: run?.quests?.sideExpired || 0,
                    sideAccepted: run?.quests?.sideAccepted || 0,
                    receipts: (profile?.quest?.receipts || []).filter((key) => String(key).indexOf('side:') === 0
                        || String(key).indexOf('chapter:') === 0).slice(-12),
                    pending: profile?.quest?.pending?.length || 0,
                    gold: profile?.gold || 0,
                    potions: { hp: profile?.potions?.hp || 0, mp: profile?.potions?.mp || 0 },
                    inventory: profile?.inventory?.length || 0,
                    saveState: profile?.quest?.saveState || 'none',
                    stats: run?.quests?.stats ? {
                        kills: run.quests.stats.kills.total,
                        rooms: run.quests.stats.rooms.length,
                        roomsNonBoss: run.quests.stats.roomsNonBoss,
                        picks: run.quests.stats.itemsPicked,
                        questPicks: { ...run.quests.stats.questPicked },
                        deaths: run.quests.stats.deaths,
                    } : null,
                    lastSide: run?.quests?.lastSideAction || null,
                };
            },
            'quest.s05.samples': () => {
                const last = lastS05Samples;
                if (!last) return { samples: 0, ok: 0, failures: -1, reason: 'not_run' };
                // 只回传浅层标量，避免把失败样本对象经预览桥深层序列化。
                return {
                    samples: last.samples,
                    ok: last.ok,
                    failures: last.failures,
                    depths: last.depths,
                    perDepth: last.perDepth,
                    firstFailure: last.failureExamples?.[0]
                        ? JSON.stringify(last.failureExamples[0]).slice(0, 300)
                        : '',
                };
            },
            /* S05 浅层标量：便于浏览器断言，不返回整份 sides 数组。 */
            'quest.s05.compact': () => {
                const g = getGame();
                const state = g.app.store.get();
                const run = state.run;
                const profile = state.profile;
                const snap = floorQuestSnapshot(run, profile);
                const sides = snap.sides || [];
                return {
                    depth: snap.depth,
                    chapterId: snap.chapter?.id || 0,
                    chapterEnd: snap.chapter?.chapterEnd === true,
                    mainTitle: snap.main?.title || '',
                    mainActive: snap.mainActive === true,
                    mainSteps: (snap.main?.steps || []).map((step) => `${step.progress}/${step.required}`).join(','),
                    seals: `${snap.seals?.memory ? 1 : 0}${snap.seals?.life ? 1 : 0}${snap.seals?.price ? 1 : 0}`,
                    chapterRewardState: snap.chapter?.chapterRewardState || 'none',
                    echoBonus: run?.echoBonus || 0,
                    echoStacks: profile?.quest?.echo?.stacks || 0,
                    sideCount: sides.length,
                    acceptedSides: snap.acceptedSides || 0,
                    offers: sides.filter((side) => side.offered).length,
                    abandoned: sides.filter((side) => side.abandoned).length,
                    templates: sides.map((side) => side.templateId).join(','),
                    states: sides.map((side) => side.state).join(','),
                    completed: sides.filter((side) => side.state === 'completed')
                        .map((side) => side.templateId).join(','),
                    progress: sides.map((side) => `${side.progress}/${side.required}`).join(','),
                    rewardStates: sides.map((side) => side.rewardState).join(','),
                    pending: profile?.quest?.pending?.length || 0,
                    receipts: profile?.quest?.receipts?.length || 0,
                    gold: profile?.gold || 0,
                    potionsHp: profile?.potions?.hp || 0,
                    inventory: profile?.inventory?.length || 0,
                    saveState: profile?.quest?.saveState || 'none',
                    stats: run?.quests?.stats ? {
                        kills: run.quests.stats.kills.total,
                        rooms: run.quests.stats.rooms.length,
                        roomsNonBoss: run.quests.stats.roomsNonBoss,
                        picks: run.quests.stats.itemsPicked,
                        questPicks: (run.quests.stats.questPicked.SID06 || 0),
                        deaths: run.quests.stats.deaths,
                    } : null,
                    lastSide: run?.quests?.lastSideAction || null,
                };
            },
            /* S07.1：危险支线第三槽、倒计时与 Boss 事件只读投影。 */
            'quest.s07.state': () => {
                // S07.2：第七章后的章节/仪式/Boss 只读投影，和真实运行共用同一份快照。
                const g = getGame();
                const state = g.app.store.get();
                const run = state.run;
                const profile = state.profile;
                const snap = floorQuestSnapshot(run, profile);
                const sides = snap.sides || [];
                const danger = sides.filter((side) => side.dangerous);
                const firstDanger = danger[0] || null;
                const firstSide = sides[0] || null;
                const chapter = chapterForDepth(snap.depth);
                const ritual = ritualForDepth(snap.depth);
                const boss = run?.boss || null;
                return {
                    firstSideTemplate: firstSide?.templateId || '',
                    firstSideState: firstSide?.state || '',
                    firstSideProgress: firstSide?.progress ?? -1,
                    firstSideRequired: firstSide?.required ?? -1,
                    depth: snap.depth,
                    mode: snap.mode,
                    clockMs: Math.round(run?.clockMs || 0),
                    chapterId: snap.chapter?.id || 0,
                    chapterName: snap.chapter?.name || '',
                    chapterTheme: snap.chapter?.theme || '',
                    chapterEnd: snap.chapter?.chapterEnd === true,
                    chapterHasSeal: snap.chapter?.hasSeal === true,
                    rewardDeferred: snap.chapter?.rewardDeferred === true,
                    chapterRewardState: snap.chapter?.chapterRewardState || 'none',
                    chapterCleared: snap.chapter?.chapterCleared === true,
                    bossKey: chapter?.bossKey || '',
                    bossName: chapter?.bossName || '',
                    bossActualKey: boss?.key || '',
                    bossActualName: boss?.name || '',
                    ritualKind: ritual?.kind || '',
                    ritualObjectKind: ritual?.objectKind || '',
                    ritualCount: ritual?.count || 0,
                    ritualProgress: snap.main?.steps?.[0]?.progress ?? -1,
                    ritualRequired: snap.main?.steps?.[0]?.required ?? -1,
                    ritualObjects: ritual
                        ? (run?.interactables || []).filter((entry) => entry.kind === ritual.objectKind).length
                        : 0,
                    cleared: snap.cleared === true,
                    sideCount: sides.length,
                    offers: sides.filter((side) => side.offered).length,
                    accepted: sides.filter((side) => side.accepted).length,
                    dangerCount: danger.length,
                    dangerOffers: danger.filter((side) => side.offered).length,
                    dangerAccepted: danger.filter((side) => side.accepted).length,
                    dangerFailed: danger.filter((side) => side.state === 'failed').length,
                    firstDangerTemplate: firstDanger?.templateId || '',
                    firstDangerState: firstDanger?.state || '',
                    firstDangerProgress: firstDanger?.progress ?? -1,
                    firstDangerRequired: firstDanger?.required ?? -1,
                    firstDangerFailed: firstDanger?.state === 'failed',
                    firstDangerRemainingMs: firstDanger?.timer?.remainingMs ?? -1,
                    firstDangerRunning: firstDanger?.timer?.running === true,
                    waveMonsters: (run?.monsters || []).filter((monster) => monster.questSource).length,
                    templates: sides.map((side) => side.templateId).join(','),
                    states: sides.map((side) => `${side.templateId}:${side.state}`).join('|'),
                    dangers: danger.map((side) => `${side.templateId}:${side.state}:${side.progress}/${side.required}`).join('|'),
                    timers: danger.map((side) => `${side.templateId}:${side.timer?.running ? side.timer.remainingMs : -1}`).join('|'),
                    failedReasons: danger.filter((side) => side.state === 'failed')
                        .map((side) => `${side.templateId}:${side.failureReason}`).join('|'),
                    bossSummons: run?.quests?.stats?.bossSummons || 0,
                    bossEngagedAt: run?.quests?.stats?.bossEngagedAt ?? -1,
                    bossEngaged: run?.bossEngaged === true,
                    bossSummonCount: run?.bossSummonCount || 0,
                    pending: profile?.quest?.pending?.length || 0,
                    receipts: profile?.quest?.receipts?.length || 0,
                    gold: profile?.gold || 0,
                    inventory: profile?.inventory?.length || 0,
                };
            },
            /* 预览桥对单个断言对象有大小限制：S07.2 用短键投影章节/仪式/Boss。 */
            'quest.s07.floor': () => {
                const g = getGame();
                const state = g.app.store.get();
                const run = state.run;
                const snap = floorQuestSnapshot(run, state.profile);
                const chapter = chapterForDepth(snap.depth);
                const ritual = ritualForDepth(snap.depth);
                return {
                    d: snap.depth,
                    m: snap.mode,
                    c: snap.chapter?.id || 0,
                    end: snap.chapter?.chapterEnd === true,
                    seal: snap.chapter?.hasSeal === true,
                    defer: snap.chapter?.rewardDeferred === true,
                    rw: snap.chapter?.chapterRewardState || 'none',
                    clr: snap.cleared === true,
                    cclr: snap.chapter?.chapterCleared === true,
                    bk: chapter?.bossKey || '',
                    bak: run?.boss?.key || '',
                    ban: run?.boss?.name || '',
                    rk: ritual?.objectKind || '',
                    ro: ritual
                        ? (run?.interactables || []).filter((entry) => entry.kind === ritual.objectKind).length
                        : 0,
                    rr: snap.main?.steps?.[0]?.required ?? -1,
                    en: state.profile?.quest?.endless?.unlocked === true,
                    ar: state.area || '',
                    ti: (state.profile?.quest?.titles || []).join(','),
                    ch: (state.profile?.quest?.pending || []).find((entry) => entry.kind === 'choice')?.id || '',
                    cho: ((state.profile?.quest?.pending || []).find((entry) => entry.kind === 'choice')?.options || [])
                        .map((option) => option.id).join(','),
                    fp: state.ui?.openPanel === 'finale',
                };
            },
            'quest.s07.finale': () => {
                const g = getGame();
                const state = g.app.store.get();
                const f = state.ui?.finale || null;
                const choice = (state.profile?.quest?.pending || []).find((entry) => entry.kind === 'choice');
                return {
                    open: state.ui?.openPanel === 'finale',
                    title: f?.title || '',
                    endless: state.profile?.quest?.endless?.unlocked === true,
                    item: f?.itemName || '',
                    itemPending: f?.itemPending === true,
                    pending: state.profile?.quest?.pending?.length || 0,
                    choice: choice?.id || '',
                    options: (choice?.options || []).map((option) => option.id).join(','),
                    receipts: state.profile?.quest?.receipts?.length || 0,
                };
            },
            'quest.s07.last': () => ({ ...lastS07 }),
            'quest.s07.ui': () => {
                if (typeof document === 'undefined') return { panel: '', dangerBadges: 0, timerCount: 0 };
                const markers = getGame().ui?.markerSnapshot?.() || {};
                const panel = document.querySelector('[data-ui-id="panel.quest"]');
                const sealLabels = [...document.querySelectorAll('[data-ui-id^="quest.chapterNode."] .de-chapter-node__seal')]
                    .map((node) => node.textContent.trim());
                return {
                    markerCount: markers.count ?? 0,
                    markerEdge: markers.edge ?? 0,
                    markerOnscreen: markers.onscreen ?? 0,
                    markerRitual: markers.ritual ?? 0,
                    markerBoss: markers.boss ?? 0,
                    markerHasEdge: markers.hasEdge === true,
                    markerHasOnscreen: markers.hasOnscreen === true,
                    markerLabels: markers.labels || '',
                    questCardVisible: (() => {
                        const card = document.querySelector('[data-ui-id="hud.questCard"]');
                        return !!card && card.classList.contains('is-visible');
                    })(),
                    questCardCollapsed: (() => {
                        const card = document.querySelector('[data-ui-id="hud.questCard"]');
                        return !!card && card.classList.contains('is-collapsed');
                    })(),
                    questCardRows: document.querySelectorAll('[data-ui-id="hud.questCardRows"] .de-quest-row').length,
                    questCardHasRows: document.querySelectorAll('[data-ui-id="hud.questCardRows"] .de-quest-row').length > 0,
                    questCardRowsShown: (() => {
                        const rows = document.querySelector('[data-ui-id="hud.questCardRows"]');
                        return !!rows && rows.getClientRects().length > 0;
                    })(),
                    questCardTopLeft: (() => {
                        const card = document.querySelector('[data-ui-id="hud.questCard"]');
                        if (!card) return false;
                        const rect = card.getBoundingClientRect();
                        return rect.width > 0 && rect.height > 0
                            && rect.left <= window.innerWidth * 0.25
                            && rect.top <= window.innerHeight * 0.3;
                    })(),
                    panel: panel ? 'quest' : '',
                    sideTasks: document.querySelectorAll('[data-ui-id^="quest.side."]').length,
                    dangerTasks: document.querySelectorAll('[data-ui-id^="quest.side."][data-dangerous="1"]').length,
                    dangerBadges: document.querySelectorAll('[data-ui-id="panel.quest"] .de-quest-badge--danger').length,
                    timerCount: document.querySelectorAll('[data-ui-id="panel.quest"] .de-quest-timer').length,
                    dangerNotes: document.querySelectorAll('[data-ui-id="panel.quest"] .de-quest-danger-note').length,
                    hudDanger: document.querySelectorAll('#de-quest-rows .de-quest-row--side.is-danger').length,
                    chapterNodes: document.querySelectorAll('[data-ui-id^="quest.chapterNode."]').length,
                    chapterSealLabels: sealLabels.join('|').slice(0, 120),
                    noSealLabels: sealLabels.filter((text) => text === '无新增烬印').length,
                    choiceButtons: document.querySelectorAll('[data-action="chooseQuest"]').length,
                    finalePanel: document.querySelectorAll('[data-ui-id="panel.finale"]').length,
                    finaleActions: document.querySelectorAll('[data-action="finaleContinue"],[data-action="finaleReturn"]').length,
                };
            },
            /* S06：余烬之声、章节/烬印、推荐、回响录与死亡建议的只读投影。 */
            'quest.s06.state': () => {
                const g = getGame();
                const state = g.app.store.get();
                const run = state.run;
                const profile = state.profile;
                const snap = floorQuestSnapshot(run, profile);
                const rec = recommendNext({ profile, run, area: state.area || '' });
                const advice = deathAdvice(profile);
                const timeline = snap.chapterTimeline || chapterTimeline(profile, snap.depth || 1);
                const slots = snap.sealSlots || sealSlots(profile);
                // 预览桥参数深度有限：只回传浅层标量/短字符串，不返回对象数组。
                return {
                    area: state.area || '',
                    panel: state.ui?.openPanel || '',
                    depth: snap.depth,
                    mode: snap.mode,
                    voiceKey: state.ui?.voice?.key || '',
                    voiceTitle: state.ui?.voice?.title || '',
                    entryHintSeen: (profile?.quest?.seenHints || []).includes('voice:entry'),
                    clearDepths: (profile?.quest?.firstClears || []).join(','),
                    seenHints: (profile?.quest?.seenHints || []).slice(-12).join('|'),
                    chapterId: snap.chapter?.id || 0,
                    tutorialActive: profile?.tutorial?.active === true,
                    tutorialStep: profile?.tutorial?.step || '',
                    tutorialCampLesson: profile?.tutorial?.campLesson === true,
                    tutorialCardVisible: (() => {
                        if (typeof document === 'undefined') return false;
                        const card = document.querySelector('[data-ui-id="tutorial.guide"]');
                        return !!card && card.hidden !== true;
                    })(),
                    tutorialStackBtn: typeof document !== 'undefined'
                        && !!document.querySelector('[data-ui-id="tutorial.stack"]'),
                    tutorialCampBtn: typeof document !== 'undefined'
                        && !!document.querySelector('[data-ui-id="tutorial.camp"]'),
                    chapterCount: (timeline.nodes || []).length,
                    chapterBits: (timeline.nodes || [])
                        .map((node) => `${node.id}${node.cleared ? 'c' : node.current ? 'n' : '-'}${node.sealOwned ? 's' : '-'}`)
                        .join('|'),
                    sealBits: `${snap.seals?.memory ? 1 : 0}${snap.seals?.life ? 1 : 0}${snap.seals?.price ? 1 : 0}`,
                    sealSlotBits: (slots || []).map((slot) => `${slot.key}${slot.owned ? 1 : 0}`).join('|'),
                    pending: profile?.quest?.pending?.length || 0,
                    hasPending: (profile?.quest?.pending?.length || 0) > 0,
                    pendingKinds: (profile?.quest?.pending || []).map((entry) => `${entry.kind}:${entry.potionKind || entry.itemName || entry.materialName || entry.materialKey || ''}`).join('|'),
                    pendingLabels: (snap.pending || []).map((entry) => pendingEntryLabel(entry)).join('|'),
                    recommendKey: rec.key,
                    recommendAction: rec.action,
                    recommendDepth: rec.depth || 0,
                    deathKey: advice.key,
                    deathAction: advice.action,
                    codexPage: state.ui?.codexPage || 0,
                    codexHistoryPage: state.ui?.codexHistoryPage || 0,
                    claimFeedbackOk: g.ui?.local?.claimFeedback?.ok === true,
                    claimFeedback: g.ui?.local?.claimFeedback?.text || '',
                    mainRewardGold: snap.main?.reward?.gold || 0,
                    mainRewardText: snap.main?.reward
                        ? [snap.main.reward.material?.name, snap.main.reward.potion ? '药水' : '', snap.main.reward.item?.name]
                            .filter(Boolean).join('|')
                        : '',
                    sideRewardCount: (snap.sides || []).filter((side) => !!side.reward).length,
                };
            },
            'quest.s06.voice.check': () => {
                const state = getGame().app.store.get();
                const hints = state.profile?.quest?.seenHints || [];
                const activeKey = state.ui?.voice?.key || '';
                return {
                    entrySeenCount: hints.filter((key) => key === 'voice:entry').length,
                    entryActive: activeKey === 'voice:entry',
                    activeKey,
                    hintCount: hints.length,
                };
            },
            'quest.s06.ui': () => s06UiSnapshot(getGame()),
            'quest.s06.layout': () => s06LayoutSnapshot(),
            // 844×390 安全区：目标卡不遮挡技能栏、药水/生命球、经验条、雷达与拾取按钮。
            'quest.hud.layout': () => {
                const doc = typeof document !== 'undefined' ? document : null;
                const card = doc?.querySelector('#de-quest-card') || null;
                if (!card || !card.classList.contains('is-visible')) {
                    return { visible: false, overlaps: false, heightOk: false, leftOk: false };
                }
                const rect = card.getBoundingClientRect();
                const overlap = (selector) => {
                    const node = doc.querySelector(selector);
                    if (!node) return false;
                    const style = typeof getComputedStyle === 'function' ? getComputedStyle(node) : null;
                    if (style && (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0')) return false;
                    const r = node.getBoundingClientRect();
                    if (!r.width || !r.height) return false;
                    return !(rect.right <= r.left || rect.left >= r.right || rect.bottom <= r.top || rect.top >= r.bottom);
                };
                const overlaps = overlap('.de-skillbar') || overlap('.de-orbs') || overlap('.de-xpbar')
                    || overlap('.de-mobile-bars') || overlap('[data-ui-id="hud.radar"]') || overlap('#de-pickup-btn');
                return {
                    visible: true,
                    left: Math.round(rect.left),
                    top: Math.round(rect.top),
                    width: Math.round(rect.width),
                    height: Math.round(rect.height),
                    overlaps,
                    heightOk: rect.height <= 120.5,
                    leftOk: rect.left >= 7,
                    viewport: { width: window.innerWidth, height: window.innerHeight },
                };
            },
            'quest.moved': () => {
                const run = getGame().app.store.get().run;
                if (!run || !Number.isFinite(run.startPlayerX)) return 'no';
                return Math.hypot(run.player.x - run.startPlayerX, run.player.y - run.startPlayerY) > 4 ? 'yes' : 'no';
            },
            // 预览桥只暴露前 100 个观察名；把诊断证据合并成浅层标量，避免挤出既有能力。
            'quest.checkpoints': () => ({
                dupOk: lastFactDup?.ok === true,
                dupAfterKills: lastFactDup?.after?.monstersKilled ?? -1,
                dupSecondReason: lastFactDup?.second?.reason || '',
                killOk: lastRealKill?.ok === true,
                killKilled: lastRealKill?.killed === true,
                killBeforeKills: lastRealKill?.before?.monstersKilled ?? -1,
                killAfterKills: lastRealKill?.after?.monstersKilled ?? -1,
                killFactType: lastRealKill?.fact?.type || '',
                killFactAccepted: lastRealKill?.fact?.accepted === true,
                saveOk: lastSaveCheck?.ok === true,
                saveMatches: lastSaveCheck?.matches === true,
                saveSlot: lastSaveCheck?.slot ?? -1,
                saveReason: lastSaveCheck?.save?.reason || '',
            }),
            /* S04 营地：独立区域、布局、移动/交互与挂起远征冻结证据。 */
            'camp.summary': () => {
                const g = getGame();
                const state = g.app.store.get();
                const camp = state.camp;
                const snap = camp ? campSnapshot(camp.map, camp.player) : null;
                return {
                    area: state.area || '',
                    screen: state.screen || '',
                    campLoaded: !!camp,
                    layoutOk: snap?.layoutOk === true,
                    stationCount: snap?.stationCount || 0,
                    stationIds: snap?.stationIds || [],
                    nearStation: camp?.nearStation || '',
                    runPresent: !!state.run,
                    runId: state.run?.runId || '',
                    depth: state.run?.depth || 0,
                };
            },
            'camp.layout': () => {
                const camp = getGame().app.store.get().camp;
                return camp ? validateCampLayout(camp.map) : { ok: false, reason: 'no_camp' };
            },
            'camp.state': () => campStateCompact(getGame()),
            'camp.controls': () => {
                const g = getGame();
                const state = g.app.store.get();
                const btn = typeof document !== 'undefined' ? document.querySelector('#de-pickup-btn') : null;
                const panel = typeof document !== 'undefined' ? document.querySelector('.de-panel') : null;
                const controls = g.input?.controls;
                return {
                    area: state.area || '',
                    inputPaused: controls?.paused === true,
                    inputHostPaused: controls?.hostPaused === true,
                    inputEnabled: controls?.enabled === true,
                    screen: state.screen || '',
                    prompt: state.view?.prompt || '',
                    canPickup: state.view?.canPickup === true,
                    nearStation: state.camp?.nearStation || '',
                    interactText: btn?.textContent || '',
                    interactVisible: !!btn && btn.classList.contains('is-visible'),
                    hudCamp: !!document.querySelector('.de-hud.is-camp'),
                    banner: !!document.querySelector('#de-camp-banner.is-visible'),
                    panel: state.ui?.openPanel || '',
                    panelTitle: panel?.querySelector('.de-panel__title')?.textContent || '',
                    activeTab: panel?.querySelector('.de-tab.is-active')?.textContent || '',
                    tutorialCard: !!document.querySelector('[data-ui-id="tutorial.guide"]:not([hidden])'),
                };
            },
            'camp.moved': () => {
                const state = getGame().app.store.get();
                const camp = state.camp;
                if (!camp) return 'no';
                const spawnX = camp.map?.spawn?.x || camp.player.x;
                const spawnY = camp.map?.spawn?.y || camp.player.y;
                return Math.hypot(camp.player.x - spawnX, camp.player.y - spawnY) > 4 ? 'yes' : 'no';
            },
            'camp.last': () => ({ ...lastCampAction }),
            /* S08：迁移/多槽/节奏/漏斗与最近一次系统探针的只读投影。 */
            's08.matrix': () => {
                const migration = s08MigrationMatrix();
                const pacing = s08PacingMatrix();
                const funnel = s08FunnelSnapshot(getGame());
                return {
                    ok: migration.ok && pacing.ok,
                    migration,
                    pacing,
                    funnel,
                };
            },
            's08.last': () => ({
                classes: lastS08.classes ? {
                    ok: lastS08.classes.ok === true,
                    count: lastS08.classes.count || 0,
                    classes: lastS08.classes.classes || '',
                } : null,
                systems: lastS08.systems ? {
                    ok: lastS08.systems.ok === true,
                    equipped: lastS08.systems.equipped === true,
                    socket: lastS08.systems.socket === true,
                    socketFilled: lastS08.systems.socketFilled === true,
                    socketInfo: lastS08.systems.socketInfo || '',
                    cube: lastS08.systems.cube === true,
                    potion: lastS08.systems.potion === true,
                    servicesOk: lastS08.systems.servicesOk === true,
                    services: lastS08.systems.services || '',
                    manaAfter: lastS08.systems.manaAfter || 0,
                } : null,
                samples: lastS08.samples ? {
                    samples: lastS08.samples.samples || 0,
                    failures: lastS08.samples.failures || 0,
                } : null,
            }),
            's08.regression': () => {
                lastS08Regression = runQuestSystemsRegression();
                return { ...lastS08Regression };
            },
        },
        fixtures: {},
        actions: {
            'quest.start': async (args) => {
                const a = parseArgs(args);
                // 先等待启动入口自己的真实首帧，再切换到营地/地牢；否则
                // 过早 startNewGame 会让 boot.js 永远等不到菜单帧。
                await waitForGameReady(30000);
                const g = getGame();
                const w = g.world;
                const slot = w.firstEmptySlot();
                w.startNewGame(a.classId || 'sorceress', slot < 0, slot >= 0 ? slot : undefined);
                // 等待真实营地首帧结束；测试观察与截图不应停在加载遮罩上。
                await waitLoadingReady(15000);
                return questSummary(w);
            },
            'quest.migrateSample': () => migrateSample(),
            'quest.factDup': () => { lastFactDup = duplicateFact(getGame()); return lastFactDup; },
            'quest.realKill': async () => { lastRealKill = await realKill(getGame(), prepareCombat); return lastRealKill; },
            'quest.saveRoundtrip': () => { lastSaveCheck = saveRoundtrip(getGame()); return lastSaveCheck; },
            // S02.3：真实击杀/交互推进、测试前态、领取与可控保存失败。
            'quest.target.kill': async (args) => questKill(getGame(), parseArgs(args)),
            'quest.target.interact': () => questInteract(getGame()),

            /* S03：第 1 层主线/支线/通关真实动作 */
            'quest.floor.setup': () => {
                const g = getGame();
                const profile = g.app.store.get().profile;
                if (!profile) return { ok: false, reason: 'no_profile' };
                let run = g.app.store.get().run;
                if (run && g.app.store.get().area === 'camp') g.world.resumeRun();
                if (!run || run.depth !== 1 || run.quests?.mode !== QUEST_MODE.FULL) {
                    g.world.enterDungeon(1);
                    run = g.app.store.get().run;
                }
                if (profile.tutorial?.active) g.world.tutorial.skip();
                const checks = floorCompact(g);
                lastFloorAction = {
                    action: 'floor.setup',
                    ok: checks.depth === 1 && checks.mainActive,
                    reason: checks.mainActive ? '' : 'main_inactive',
                    depth: checks.depth,
                };
                return {
                    ok: lastFloorAction.ok,
                    reason: lastFloorAction.reason,
                    depth: checks.depth,
                    mode: checks.mode,
                    mainActive: checks.mainActive,
                    mainState: checks.mainState,
                    braziers: checks.braziers,
                    sideState: checks.sideState,
                    tutorialStep: checks.tutorialStep,
                };
            },
            'quest.tutorial.skip': () => {
                const g = getGame();
                const profile = g.app.store.get().profile;
                if (!profile) return { ok: false, reason: 'no_profile' };
                if (profile.tutorial?.active) g.world.tutorial.skip();
                else g.world.onTutorialFinished(profile.tutorial?.step || 'done');
                const checks = floorCompact(g);
                lastFloorAction = {
                    action: 'tutorial.skip',
                    ok: checks.mainActive,
                    reason: checks.mainActive ? '' : 'main_inactive',
                    depth: checks.depth,
                };
                return {
                    ok: lastFloorAction.ok,
                    reason: lastFloorAction.reason,
                    depth: checks.depth,
                    mode: checks.mode,
                    mainActive: checks.mainActive,
                    mainState: checks.mainState,
                    braziers: checks.braziers,
                    sideState: checks.sideState,
                    tutorialStep: checks.tutorialStep,
                };
            },
            'quest.brazier.interact': (args) => {
                const a = parseArgs(args);
                const g = getGame();
                const run = ensurePlayable(g);
                let key = (Number(a.index) === 1 || a.index === 'b') ? 'brazier-1' : 'brazier-0';
                const step = (findMainTarget(run)?.steps || []).find((entry) => entry.key === key);
                if (!step || step.done) {
                    const other = (findMainTarget(run)?.steps || []).find((entry) => entry.group === 'ritual' && !entry.done);
                    if (other) key = other.key;
                }
                const object = floorObjectForStep(run, key);
                if (!object) {
                    lastFloorAction = { action: 'brazier.interact', ok: false, reason: 'no_object', depth: run.depth };
                    return lastFloorAction;
                }
                standNearObject(g, object);
                const result = g.world.requestInteract('test', object.uid);
                const checks = floorCompact(g);
                lastFloorAction = {
                    action: 'brazier.interact',
                    ok: result?.ok === true,
                    reason: result?.reason || '',
                    depth: run.depth,
                    braziers: checks.braziers,
                };
                return {
                    ok: lastFloorAction.ok,
                    reason: lastFloorAction.reason,
                    targetUid: object.uid,
                    available: object.available === true,
                    braziers: checks.braziers,
                    depth: run.depth,
                };
            },
            /** S05 各层仪式：逐座交互火盆/根须/魂灯，走真实距离/视线/防重与事实链。 */
            'quest.s05.main.ritual': async () => {
                const g = getGame();
                const run = ensurePlayable(g);
                if (!run) return { ok: false, reason: 'no_run' };
                const main = findMainTarget(run);
                if (!main) return { ok: false, reason: 'no_main' };
                let committed = 0;
                for (const step of main.steps.filter((entry) => entry.group === 'ritual')) {
                    if (step.done) { committed++; continue; }
                    const object = (run.interactables || []).find((entry) => entry.uid === step.targetUid);
                    if (!object) continue;
                    const stand = findNearSpot(run, object, 70, 14) || findNearSpot(run, object, 100, 14);
                    if (stand) {
                        run.player.x = stand.x;
                        run.player.y = stand.y;
                        run.camera.x = stand.x;
                        run.camera.y = stand.y;
                    }
                    g.world.updatePrompt(run);
                    const result = g.world.requestInteract('test', object.uid);
                    if (result?.ok) committed++;
                    await sleep(30);
                }
                const checks = floorQuestSnapshot(run, g.app.store.get().profile);
                return {
                    ok: (checks.main?.steps?.[0]?.done === true),
                    committed,
                    ritual: checks.main?.steps?.[0]?.progress ?? -1,
                    required: checks.main?.steps?.[0]?.required ?? -1,
                };
            },
            'quest.boss.kill': () => floorBossKill(getGame()),
            'quest.fragment.interact': () => {
                const g = getGame();
                const run = ensurePlayable(g);
                const object = floorObjectForStep(run, 'final');
                if (!object) {
                    lastFloorAction = { action: 'fragment.interact', ok: false, reason: 'no_object', depth: run.depth };
                    return lastFloorAction;
                }
                const availableBefore = object.available === true;
                if (availableBefore) standNearObject(g, object);
                const result = availableBefore
                    ? g.world.requestInteract('test', object.uid)
                    : { ok: false, reason: 'unavailable' };
                const checks = floorCompact(g);
                lastFloorAction = {
                    action: 'fragment.interact',
                    ok: result?.ok === true,
                    reason: result?.reason || '',
                    depth: run.depth,
                    rewardGranted: checks.mainRewardState === 'granted',
                };
                return {
                    ok: lastFloorAction.ok,
                    reason: lastFloorAction.reason,
                    availableBefore,
                    depth: run.depth,
                    mainState: checks.mainState,
                    mainRewardState: checks.mainRewardState,
                    cleared: checks.cleared,
                    exitActive: checks.exitActive,
                    pending: checks.pending,
                };
            },
            'quest.side.kill': async (args) => {
                const a = parseArgs(args);
                return floorSideKill(getGame(), a.count);
            },
            'quest.floor.descend': async (args) => {
                const a = parseArgs(args);
                const g = getGame();
                const run = ensurePlayable(g);
                const p = run.player;
                const saved = { x: p.x, y: p.y };
                const doorLocked = g.world.requestDescend('test');
                p.x = run.map.exit.x + 400;
                p.y = run.map.exit.y;
                const far = g.world.requestDescend('test');
                p.x = run.map.exit.x;
                p.y = run.map.exit.y;
                run.camera.x = p.x;
                run.camera.y = p.y;
                const near = g.world.requestDescend('test');
                const entered = g.app.store.get().run !== run;
                if (entered) await waitLoadingReady(15000);
                if (!entered) {
                    p.x = saved.x;
                    p.y = saved.y;
                }
                lastFloorAction = {
                    action: 'descend',
                    ok: near?.ok === true,
                    reason: near?.reason || '',
                    depth: entered ? (g.app.store.get().run?.depth || 0) : run.depth,
                    far: far?.reason || '',
                    locked: doorLocked?.reason || '',
                    entered,
                };
                return {
                    ok: lastFloorAction.ok,
                    reason: lastFloorAction.reason,
                    far: lastFloorAction.far,
                    locked: lastFloorAction.locked,
                    entered,
                    depth: lastFloorAction.depth,
                    depthBefore: run.depth,
                };
            },
            'quest.floor.repeat': () => {
                const g = getGame();
                const w = g.world;
                const first = w.commitFloorClear('test-repeat');
                const second = w.commitFloorClear('test-repeat');
                const checks = floorCompact(g);
                lastFloorAction = {
                    action: 'repeat',
                    ok: first?.ok === true,
                    repeat: second?.reason || '',
                    depth: checks.depth,
                    firstClear: first?.firstClear === true,
                };
                return {
                    ok: lastFloorAction.ok,
                    repeat: lastFloorAction.repeat,
                    firstClear: lastFloorAction.firstClear,
                    depth: checks.depth,
                    mainReceipts: checks.mainReceipts,
                    pending: checks.pending,
                };
            },
            'quest.floor.reenter': () => {
                const g = getGame();
                const profile = g.app.store.get().profile;
                const run = g.app.store.get().run;
                if (!profile || !run) return { ok: false, reason: 'no_run' };
                const before = {
                    depth: run.depth,
                    receipts: profile.quest.receipts.length,
                    firstClears: profile.quest.firstClears.slice(),
                    echo: profile.quest.echo.stacks,
                    gold: profile.gold,
                };
                g.world.enterDungeon(before.depth);
                const afterRun = g.app.store.get().run;
                const asCompact = {
                    action: 'reenter',
                    ok: afterRun !== run,
                    reason: afterRun !== run ? '' : 'same_run',
                    depth: before.depth,
                    receipts: profile.quest.receipts.length,
                    firstClears: profile.quest.firstClears.slice(),
                    echo: profile.quest.echo.stacks,
                    gold: profile.gold,
                };
                lastFloorAction = asCompact;
                lastQuestReenter = { ...asCompact, ...questCompact(g) };
                return {
                    ok: asCompact.ok,
                    reason: asCompact.reason,
                    depth: before.depth,
                    receiptsBefore: before.receipts,
                    receiptsAfter: asCompact.receipts,
                    firstClearCount: asCompact.firstClears.length,
                    echoStacks: asCompact.echo,
                    goldBefore: before.gold,
                    goldAfter: asCompact.gold,
                };
            },
            'quest.floor.legacy': async () => {
                const g = getGame();
                const profile = g.app.store.get().profile;
                if (!profile) {
                    lastFloorAction = { action: 'legacy', ok: false, reason: 'no_profile' };
                    console.warn('[quest.floor.legacy]', 'no_profile');
                    return lastFloorAction;
                }
                if ((profile.maxDepth || 1) < 2) {
                    lastFloorAction = { action: 'legacy', ok: false, reason: 'depth_locked' };
                    console.warn('[quest.floor.legacy]', JSON.stringify({
                        reason: 'depth_locked',
                        maxDepth: profile.maxDepth,
                        depth: g.app.store.get().run?.depth || 0,
                    }));
                    return lastFloorAction;
                }
                g.world.enterDungeon(2);
                const legacyRun = g.app.store.get().run;
                const mode = legacyRun.quests.mode;
                const targets = legacyRun.quests.targets.length;
                const kill = await floorBossKill(g);
                const p = legacyRun.player;
                p.x = legacyRun.map.exit.x;
                p.y = legacyRun.map.exit.y;
                legacyRun.camera.x = p.x;
                legacyRun.camera.y = p.y;
                const descend = g.world.requestDescend('test');
                const entered = g.app.store.get().run !== legacyRun;
                lastFloorAction = {
                    action: 'legacy',
                    ok: mode === QUEST_MODE.LEGACY && targets === 0 && kill.ok === true
                        && legacyRun.exitActive === true && entered === true,
                    reason: '',
                    depth: entered ? g.app.store.get().run.depth : legacyRun.depth,
                    bossExitActive: legacyRun.exitActive === true,
                    entered,
                };
                const legacyResult = {
                    ...lastFloorAction,
                    mode,
                    targets,
                    bossKilled: kill.ok === true,
                    descendReason: descend?.reason || '',
                    depthBefore: legacyRun.depth,
                };
                lastFloorAction = legacyResult;
                console.warn('[quest.floor.legacy]', JSON.stringify(legacyResult));
                return legacyResult;
            },
            'quest.floor.checks': () => {
                const checks = floorCompact(getGame());
                return {
                    depth: checks.depth,
                    mode: checks.mode,
                    mainActive: checks.mainActive,
                    mainState: checks.mainState,
                    braziers: checks.braziers,
                    bossDone: checks.bossDone,
                    finalDone: checks.finalDone,
                    cleared: checks.cleared,
                    exitActive: checks.exitActive,
                };
            },
            /* S05：章节/八种支线的真实动作与生成样本。 */
            'quest.s05.enter': async (args) => {
                const a = parseArgs(args);
                const g = getGame();
                const w = g.world;
                let profile = g.app.store.get().profile;
                if (!profile) {
                    ensureRunningSlot(g);
                    profile = g.app.store.get().profile;
                }
                if (!profile) return { ok: false, reason: 'no_profile' };
                const depth = Math.max(1, Math.min(9, Math.round(Number(a.depth) || 1)));
                profile.maxDepth = Math.max(profile.maxDepth || 1, depth);
                profile.selectedDepth = depth;
                if (profile.tutorial?.active) w.tutorial.skip();
                // 自测夹具：只指定本层支线模板，其余仍走真实生成/接取/奖励链。
                w.debugSideTemplates = a.template ? [String(a.template)] : null;
                w.enterDungeon(depth);
                w.debugSideTemplates = null;
                await waitLoadingReady(15000);
                if (profile.tutorial?.active) w.tutorial.skip();
                const state = gameSelfTestState(g);
                return {
                    ok: state.area === 'dungeon' && state.depth === depth,
                    area: state.area,
                    depth: state.depth,
                    mode: state.mode,
                    chapterId: state.chapterId,
                    sides: state.sides,
                };
            },
            'quest.s05.accept': (args) => {
                const a = parseArgs(args);
                const g = getGame();
                const run = g.app.store.get().run;
                if (!run) return { ok: false, reason: 'no_run' };
                const sides = (run.quests?.targets || []).filter((target) => target.kind === 'side');
                const target = a.uid
                    ? sides.find((entry) => entry.uid === a.uid)
                    : (a.template
                        ? sides.find((entry) => entry.templateId === String(a.template).toUpperCase()
                            || entry.template === a.template)
                        : sides.find((entry) => entry.state === 'offered' || entry.state === 'abandoned'));
                if (!target) return { ok: false, reason: 'no_side' };
                const result = g.world.acceptQuestSide(target.uid);
                return { ...result, templateId: target.templateId };
            },
            'quest.s05.abandon': (args) => {
                const a = parseArgs(args);
                const g = getGame();
                const run = g.app.store.get().run;
                if (!run) return { ok: false, reason: 'no_run' };
                const sides = (run.quests?.targets || []).filter((target) => target.kind === 'side');
                const target = a.uid
                    ? sides.find((entry) => entry.uid === a.uid)
                    : sides.find((entry) => entry.state === 'accepted');
                if (!target) return { ok: false, reason: 'no_side' };
                return g.world.abandonQuestSide(target.uid);
            },
            'quest.s05.kill': async (args) => {
                const a = parseArgs(args);
                const g = getGame();
                const w = g.world;
                const run = ensurePlayable(g);
                if (!run) return { ok: false, reason: 'no_run' };
                const count = Math.max(1, Math.min(10, Math.round(Number(a.count) || 1)));
                const rank = a.rank === 'elite' ? 'elite' : (a.rank === 'champion' ? 'champion' : 'normal');
                // 若当前支线指定了怪物类型，击杀夹具生成同 key 的怪，保证走真实指定类型计数。
                const side = findSideTarget(run);
                const wantedKey = side?.steps?.[0]?.monsterKey || '';
                const template = (wantedKey && MONSTERS.find((entry) => entry.key === wantedKey))
                    || MONSTERS.find((entry) => entry.minDepth <= run.depth) || MONSTERS[0];
                const before = { ...run.quests.stats.kills };
                for (let i = 0; i < count; i++) {
                    const p = run.player;
                    const spot = findNearSpot(run, p, 52 + i * 6, 14) || { x: p.x + 48, y: p.y };
                    const monster = w.createMonster(template, spot.x, spot.y, run.depth, rank, run.questRng);
                    monster.hp = monster.maxHp = 1;
                    monster.aggroed = false;
                    monster.aggroRange = 0;
                    monster.speed = 0;
                    monster.attackTimer = 1e9;
                    run.monsters.push(monster);
                    w.damageMonster(run, monster, [{ amount: 99999, element: 'physical' }], { source: 'test' });
                    await sleep(10);
                }
                const state = gameSelfTestState(g);
                return {
                    ok: true,
                    rank,
                    count,
                    killsBefore: before.total,
                    killsAfter: run.quests.stats.kills.total,
                    sides: state.sides,
                };
            },
            'quest.s05.side.interact': async (args) => {
                const a = parseArgs(args);
                const g = getGame();
                const w = g.world;
                const run = ensurePlayable(g);
                if (!run) return { ok: false, reason: 'no_run' };
                const limit = Math.max(1, Math.min(8, Math.round(Number(a.count) || 4)));
                let committed = 0;
                for (let round = 0; round < limit; round++) {
                    const object = (run.interactables || []).find((entry) => (
                        entry.role === 'side' && entry.available === true && entry.state === 'idle'
                    ));
                    if (!object) break;
                    const stand = findNearSpot(run, object, 62, 14) || findNearSpot(run, object, 90, 14);
                    if (stand) {
                        run.player.x = stand.x;
                        run.player.y = stand.y;
                        run.camera.x = stand.x;
                        run.camera.y = stand.y;
                    }
                    w.updatePrompt(run);
                    const result = w.requestInteract('test', object.uid);
                    if (result?.ok) committed++;
                    await sleep(20);
                }
                const state = gameSelfTestState(g);
                return { ok: committed > 0, committed, sides: state.sides };
            },
            'quest.s05.shards': async () => {
                const g = getGame();
                const w = g.world;
                const run = ensurePlayable(g);
                if (!run) return { ok: false, reason: 'no_run' };
                const side = (run.quests?.targets || []).find((entry) => entry.templateId === 'SID06');
                if (!side) return { ok: false, reason: 'no_relic_side' };
                if (side.state === 'offered' || side.state === 'abandoned') {
                    w.acceptQuestSide(side.uid);
                }
                if (!side.shardsSpawned) w.spawnQuestShards(run, side);
                let picked = 0;
                for (let guard = 0; guard < 8; guard++) {
                    const ground = run.groundItems.find((entry) => entry.questSource === 'SID06');
                    if (!ground) break;
                    run.player.x = ground.x;
                    run.player.y = ground.y;
                    run.camera.x = ground.x;
                    run.camera.y = ground.y;
                    w.pickup(ground.id);
                    picked++;
                    await sleep(20);
                }
                const state = gameSelfTestState(g);
                return { ok: picked > 0, picked, sides: state.sides };
            },
            'quest.s05.rooms': async () => {
                const g = getGame();
                const w = g.world;
                const run = ensurePlayable(g);
                if (!run) return { ok: false, reason: 'no_run' };
                const rooms = run.map.rooms.filter((room) => room !== run.map.bossRoom);
                let visited = 0;
                for (const room of rooms) {
                    const point = { x: (room.cx + 0.5) * 64, y: (room.cy + 0.5) * 64 };
                    run.player.x = point.x;
                    run.player.y = point.y;
                    run.camera.x = point.x;
                    run.camera.y = point.y;
                    w.updateRoomVisit(run);
                    visited++;
                    await sleep(8);
                }
                const state = gameSelfTestState(g);
                return { ok: visited > 0, visited, rooms: run.quests.stats.rooms.length, sides: state.sides };
            },
            'quest.s05.samples': () => {
                const g = getGame();
                const w = g.world;
                const samples = [];
                const failures = [];
                for (let depth = 1; depth <= 9; depth++) {
                    for (let i = 0; i < 20; i++) {
                        const seed = 1000 + i * 7919 + depth * 101;
                        let result = null;
                        try {
                            result = w.debugFloorQuestSample(depth, seed);
                        } catch (error) {
                            result = { depth, seed, ok: false, failures: [`exception:${error?.name || 'Error'}`] };
                        }
                        samples.push(result);
                        if (!result?.ok) failures.push(result);
                    }
                }
                lastS05Samples = {
                    samples: samples.length,
                    ok: samples.filter((entry) => entry.ok).length,
                    failures: failures.length,
                    failureExamples: failures.slice(0, 5),
                    depths: 9,
                    perDepth: 20,
                };
                return lastS05Samples;
            },
            /* S07.1：危险支线的真实进入、接取、计时、Boss 事件与完成/失败动作。 */
            'quest.s07.enter': async (args) => {
                const a = parseArgs(args);
                const g = getGame();
                const w = g.world;
                let profile = g.app.store.get().profile;
                if (!profile) {
                    ensureRunningSlot(g);
                    profile = g.app.store.get().profile;
                }
                if (!profile) return { ok: false, reason: 'no_profile' };
                const depth = Math.max(1, Math.min(9, Math.round(Number(a.depth) || 4)));
                profile.maxDepth = Math.max(profile.maxDepth || 1, depth);
                profile.selectedDepth = depth;
                if (profile.tutorial?.active) w.tutorial.skip();
                w.debugSideTemplates = a.template ? [String(a.template)] : null;
                w.enterDungeon(depth);
                w.debugSideTemplates = null;
                await waitLoadingReady(15000);
                if (profile.tutorial?.active) w.tutorial.skip();
                const state = gameSelfTestState(g);
                return {
                    ok: state.area === 'dungeon' && state.depth === depth,
                    area: state.area,
                    depth: state.depth,
                    mode: state.mode,
                    sideCount: state.sides.length,
                    sides: state.sides.map((side) => `${side.templateId}:${side.state}:${side.dangerous ? 'D' : '-'}`).join('|'),
                };
            },
            'quest.s07.accept': (args) => {
                const a = parseArgs(args);
                const g = getGame();
                const run = g.app.store.get().run;
                if (!run) return { ok: false, reason: 'no_run' };
                const sides = (run.quests?.targets || []).filter((target) => target.kind === 'side');
                const target = a.uid
                    ? sides.find((entry) => entry.uid === a.uid)
                    : (a.template
                        ? sides.find((entry) => entry.templateId === String(a.template).toUpperCase())
                        : sides.find((entry) => entry.state === 'offered' && entry.dangerous));
                if (!target) return { ok: false, reason: 'no_side' };
                const result = g.world.acceptQuestSide(target.uid);
                return {
                    ...result,
                    templateId: target.templateId,
                    dangerous: target.dangerous === true,
                    deadlineAt: target.deadlineAt,
                    clockMs: Math.round(run.clockMs || 0),
                };
            },
            'quest.s07.advance': (args) => {
                const a = parseArgs(args);
                const g = getGame();
                const run = g.app.store.get().run;
                if (!run) return { ok: false, reason: 'no_run' };
                const ms = Math.max(0, Math.min(300000, Math.round(Number(a.ms) || 0)));
                run.clockMs = Math.max(0, Math.round(run.clockMs || 0)) + ms;
                if (run.quests) run.quests.clockMs = run.clockMs;
                const actions = g.world.tickSideDeadlines(run);
                return { ok: true, ms, actions, state: gameSelfTestState(g) };
            },
            'quest.s07.tick': () => {
                const g = getGame();
                const run = g.app.store.get().run;
                if (!run) return { ok: false, reason: 'no_run' };
                const actions = g.world.tickSideDeadlines(run);
                return { ok: true, actions, state: gameSelfTestState(g) };
            },
            'quest.s07.interact': async (args) => {
                const a = parseArgs(args);
                const g = getGame();
                const run = ensurePlayable(g);
                if (!run) return { ok: false, reason: 'no_run' };
                const limit = Math.max(1, Math.min(8, Math.round(Number(a.count) || 4)));
                let committed = 0;
                for (let round = 0; round < limit; round++) {
                    const object = (run.interactables || []).find((entry) => (
                        entry.role === 'side' && entry.available === true && entry.state === 'idle'
                    ));
                    if (!object) break;
                    const stand = findNearSpot(run, object, 62, 14) || findNearSpot(run, object, 90, 14);
                    if (stand) {
                        run.player.x = stand.x;
                        run.player.y = stand.y;
                        run.camera.x = stand.x;
                        run.camera.y = stand.y;
                    }
                    g.world.updatePrompt(run);
                    const result = g.world.requestInteract('test', object.uid);
                    if (result?.ok) committed++;
                    await sleep(25);
                }
                return { ok: committed > 0, committed, state: gameSelfTestState(g) };
            },
            'quest.s07.kill.wave': async () => {
                const g = getGame();
                const w = g.world;
                const run = ensurePlayable(g);
                if (!run) return { ok: false, reason: 'no_run' };
                let killed = 0;
                for (const monster of run.monsters.slice()) {
                    if (monster.dead || !monster.questSource) continue;
                    monster.hp = 1;
                    w.damageMonster(run, monster, [{ amount: 99999, element: 'physical' }], { source: 'test' });
                    killed++;
                    await sleep(6);
                }
                const actions = w.tickSideDeadlines(run);
                return { ok: killed > 0, killed, actions, state: gameSelfTestState(g) };
            },
            'quest.s07.runes': async () => {
                const g = getGame();
                const w = g.world;
                const run = ensurePlayable(g);
                if (!run) return { ok: false, reason: 'no_run' };
                let picked = 0;
                for (let guard = 0; guard < 10; guard++) {
                    let ground = run.groundItems.find((entry) => entry.questSource === 'SID09');
                    if (!ground) {
                        // SID09 保底优先标记真实怪物；测试通过真实死亡/掉落路径把符文取出来。
                        const marked = run.monsters.find((monster) => (
                            !monster.dead && monster.questGuaranteedRune && !monster.questRuneDropped
                        ));
                        if (!marked) break;
                        marked.hp = 1;
                        w.damageMonster(run, marked, [{ amount: 99999, element: 'physical' }], { source: 'test' });
                        await sleep(15);
                        ground = run.groundItems.find((entry) => entry.questSource === 'SID09');
                    }
                    if (!ground) break;
                    run.player.x = ground.x;
                    run.player.y = ground.y;
                    run.camera.x = ground.x;
                    run.camera.y = ground.y;
                    w.pickup(ground.id);
                    picked++;
                    await sleep(15);
                }
                return { ok: picked > 0, picked, state: gameSelfTestState(g) };
            },
            'quest.s07.boss.summon': () => {
                const g = getGame();
                const w = g.world;
                const run = ensurePlayable(g);
                const boss = run?.monsters?.find((entry) => entry.isBoss && !entry.dead) || run?.boss;
                if (!boss) return { ok: false, reason: 'no_boss' };
                w.triggerBossAbility(run, boss, { id: 'summon', count: 1 });
                const actions = w.tickSideDeadlines(run);
                return {
                    ok: true,
                    summonCount: run.bossSummonCount || 0,
                    actions,
                    state: gameSelfTestState(g),
                };
            },
            'quest.s07.boss.engage': () => {
                const g = getGame();
                const w = g.world;
                const run = ensurePlayable(g);
                const boss = run?.monsters?.find((entry) => entry.isBoss && !entry.dead) || run?.boss;
                if (!boss) return { ok: false, reason: 'no_boss' };
                boss.x = run.player.x + 60;
                boss.y = run.player.y;
                boss.aggroed = false;
                boss.aggroRange = 9999;
                boss.introTimer = 0;
                w.updateMonsters(run, 16, 0.016);
                const actions = w.tickSideDeadlines(run);
                return {
                    ok: run.bossEngaged === true,
                    engaged: run.bossEngaged === true,
                    actions,
                    state: gameSelfTestState(g),
                };
            },
            /** 面板暂停冻结探针：真实 update + clockMs 不应推进危险倒计时。 */
            'quest.s07.pause': () => {
                const g = getGame();
                const w = g.world;
                const run = g.app.store.get().run;
                if (!run) return { ok: false, reason: 'no_run' };
                const snapBefore = gameSelfTestState(g);
                const clockBefore = Math.round(run.clockMs || 0);
                w.openPanel('inventory');
                w.update(700);
                const clockPaused = Math.round(run.clockMs || 0);
                const snapPaused = gameSelfTestState(g);
                w.closePanel();
                lastS07 = {
                    action: 'pause',
                    ok: clockPaused === clockBefore,
                    clockBefore,
                    clockPaused,
                    clockDelta: clockPaused - clockBefore,
                    timersBefore: snapBefore.sides.filter((side) => side.dangerous).map((side) => side.timerRemainingMs).join(','),
                    timersPaused: snapPaused.sides.filter((side) => side.dangerous).map((side) => side.timerRemainingMs).join(','),
                };
                return { ...lastS07, state: gameSelfTestState(g) };
            },
            'quest.s07.boss.kill': async () => {
                const result = await floorBossKill(getGame());
                const actions = getGame().world.tickSideDeadlines(getGame().app.store.get().run);
                return { ...result, actions, state: gameSelfTestState(getGame()) };
            },
            'quest.s07.choose': async (args) => {
                const a = parseArgs(args);
                const g = getGame();
                const profile = g.app.store.get().profile;
                if (!profile) return { ok: false, reason: 'no_profile' };
                const pending = (profile.quest?.pending || []).find((entry) => (
                    entry.kind === 'choice' && (!a.pendingId || entry.id === a.pendingId)
                ));
                if (!pending) return { ok: false, reason: 'no_choice' };
                const optionId = a.optionId || pending.options?.[0]?.id || '';
                const result = g.world.chooseQuestPending(pending.id, optionId);
                return { ...result, state: gameSelfTestState(g) };
            },
            'quest.s07.finale.continue': async () => {
                const g = getGame();
                const result = g.world.finaleContinue();
                if (result.ok) await waitLoadingReady(15000);
                return { ...result, state: gameSelfTestState(g), depth: g.app.store.get().run?.depth || 0 };
            },
            'quest.s07.finale.return': async () => {
                const g = getGame();
                const result = g.world.finaleReturn();
                await waitLoadingReady(15000);
                return {
                    ...result,
                    state: gameSelfTestState(g),
                    area: g.app.store.get().area || '',
                    panel: g.app.store.get().ui?.openPanel || '',
                };
            },
            /* S06：余烬之声、回响录、推荐与死亡建议的真实入口。 */
            'quest.s06.voice.evaluate': () => {
                const g = getGame();
                const run = g.app.store.get().run;
                const key = g.world.updateVoice(run);
                const state = g.app.store.get();
                return {
                    ok: !!key,
                    key,
                    voice: state.ui?.voice ? { key: state.ui.voice.key, title: state.ui.voice.title } : null,
                    seenHints: (state.profile?.quest?.seenHints || []).slice(-8),
                };
            },
            'quest.s06.voice.dismiss': () => getGame().world.dismissVoice(),
            'quest.s06.codex.open': () => {
                const g = getGame();
                g.world.openPanel('quest');
                const result = g.world.openCodex('quest');
                const state = g.app.store.get();
                return {
                    ...result,
                    panel: state.ui?.openPanel || '',
                    page: state.ui?.codexPage || 0,
                    returnPanel: state.ui?.codexReturn || '',
                };
            },
            'quest.s06.codex.page': (args) => {
                const a = parseArgs(args);
                return getGame().world.setCodexPage(a.page);
            },
            'quest.s06.codex.turn': (args) => {
                const a = parseArgs(args);
                return getGame().world.codexTurn(a.dir);
            },
            'quest.s06.codex.close': () => getGame().world.closeCodex(),
            'quest.s06.guide.run': (args) => {
                const a = parseArgs(args);
                const g = getGame();
                const state = g.app.store.get();
                const rec = recommendNext({ profile: state.profile, run: state.run, area: state.area || '' });
                const result = g.world.runGuideAction({
                    action: a.action || rec.action,
                    panel: a.panel || rec.panel || '',
                    depth: a.depth || rec.depth || 0,
                });
                const after = g.app.store.get();
                return {
                    ok: result.ok === true,
                    reason: result.reason || '',
                    key: rec.key,
                    action: result.action || rec.action,
                    area: after.area || '',
                    panel: after.ui?.openPanel || '',
                    depth: after.run?.depth || 0,
                };
            },
            'quest.s06.death.advice': () => getGame().world.runDeathAdvice(),
            /** 真实章节通关助手：仪式、Boss、残片都走既有交互/伤害入口，多轮重试站位。 */
            'quest.s06.chapter.clear': async (args) => {
                const a = parseArgs(args);
                const g = getGame();
                const w = g.world;
                const depth = Math.max(1, Math.min(9, Math.round(Number(a.depth) || 2)));
                const before = g.app.store.get();
                // 自测夹具：按请求层数补齐解锁，生产解锁仍只由 commitFloorClear 提升。
                if (before.profile) {
                    before.profile.maxDepth = Math.max(before.profile.maxDepth || 1, depth);
                    before.profile.selectedDepth = depth;
                }
                let state = g.app.store.get();
                if (state.area !== 'dungeon' || state.run?.depth !== depth) {
                    w.enterDungeon(depth);
                }
                await waitLoadingReady(15000);
                const profile = g.app.store.get().profile;
                if (profile?.tutorial?.active) w.tutorial.skip();
                const run = g.app.store.get().run;
                const main = findMainTarget(run);
                if (!run || !main) return { ok: false, reason: 'no_main', depth: run?.depth || 0 };
                for (let pass = 0; pass < 3; pass++) {
                    for (const step of main.steps.filter((entry) => entry.group === 'ritual' && !entry.done)) {
                        const object = (run.interactables || []).find((entry) => entry.uid === step.targetUid);
                        if (!object) continue;
                        const stand = findNearSpot(run, object, 70, 14)
                            || findNearSpot(run, object, 100, 14)
                            || findNearSpot(run, object, 44, 14);
                        if (stand) {
                            run.player.x = stand.x;
                            run.player.y = stand.y;
                            run.camera.x = stand.x;
                            run.camera.y = stand.y;
                        }
                        w.updatePrompt(run);
                        w.requestInteract('test', object.uid);
                        await sleep(20);
                    }
                    const ritual = main.steps.filter((entry) => entry.group === 'ritual');
                    if (ritual.length && ritual.every((entry) => entry.done)) break;
                }
                const boss = run.monsters.find((entry) => entry.isBoss && !entry.dead) || run.boss;
                if (boss && !boss.dead) {
                    boss.hp = 1;
                    boss.aggroed = false;
                    boss.attackTimer = 1e9;
                    w.damageMonster(run, boss, [{ amount: 99999, element: 'physical' }], { source: 'test' });
                    await sleep(120);
                }
                for (let pass = 0; pass < 3; pass++) {
                    const finalStep = main.steps.find((entry) => entry.key === 'final');
                    if (finalStep?.done || main.state === 'completed') break;
                    const object = (run.interactables || []).find((entry) => entry.uid === finalStep?.targetUid);
                    if (!object) break;
                    w.quests.syncObjects(run);
                    const stand = findNearSpot(run, object, 70, 14) || findNearSpot(run, object, 100, 14);
                    if (stand) {
                        run.player.x = stand.x;
                        run.player.y = stand.y;
                        run.camera.x = stand.x;
                        run.camera.y = stand.y;
                    }
                    w.updatePrompt(run);
                    w.requestInteract('test', object.uid);
                    await sleep(100);
                }
                await sleep(150);
                const snap = floorQuestSnapshot(run, profile);
                const result = {
                    ok: run.cleared === true,
                    depth: run.depth,
                    clearDepths: (profile?.quest?.firstClears || []).join(','),
                    sealBits: `${snap.seals?.memory ? 1 : 0}${snap.seals?.life ? 1 : 0}${snap.seals?.price ? 1 : 0}`,
                    mainState: snap.main?.state || '',
                    chapterId: snap.chapter?.id || 0,
                    chapterName: snap.chapter?.name || '',
                    chapterHasSeal: snap.chapter?.hasSeal === true,
                    rewardDeferred: snap.chapter?.rewardDeferred === true,
                    chapterRewardState: snap.chapter?.chapterRewardState || 'none',
                    pendingCount: profile?.quest?.pending?.length || 0,
                    pendingKinds: (profile?.quest?.pending || []).map((entry) => entry.kind).join(','),
                    titles: (profile?.quest?.titles || []).join(','),
                    endless: profile?.quest?.endless?.unlocked === true,
                    finaleOpen: g.app.store.get().ui?.openPanel === 'finale',
                    bossKey: run.boss?.key || '',
                    bossName: run.boss?.name || '',
                    ritualObjectKind: ritualForDepth(run.depth)?.objectKind || '',
                    reason: run.cleared ? '' : (main.steps.find((entry) => !entry.done)?.key || 'not_cleared'),
                };
                // 诊断可见：返回浅层原因，便于浏览器结果直接定位失败关卡。
                console.warn('[quest.s06.chapter.clear]', JSON.stringify({
                    ...result,
                    active: main.active === true,
                    steps: main.steps.map((entry) => `${entry.key}:${entry.progress}/${entry.required}${entry.done ? 'd' : ''}`).join(','),
                    objects: (run.interactables || []).map((entry) => `${entry.uid.split(':').slice(-1)[0]}:${entry.available ? 1 : 0}:${entry.state}`).join('|'),
                }));
                return result;
            },
            'quest.s06.pending.claimAll': () => {
                const g = getGame();
                const profile = g.app.store.get().profile;
                let claimed = 0;
                const reasons = [];
                for (let guard = 0; guard < 8; guard++) {
                    const entry = profile?.quest?.pending?.[0];
                    if (!entry) break;
                    const result = g.world.claimQuestPending(entry.id);
                    if (result.ok) {
                        claimed++;
                        continue;
                    }
                    reasons.push(result.reason || 'claim_failed');
                    break;
                }
                return {
                    ok: (profile?.quest?.pending?.length || 0) === 0,
                    claimed,
                    remaining: profile?.quest?.pending?.length || 0,
                    reasons: reasons.join(','),
                };
            },
            'quest.quest.setup': (args) => {
                const a = parseArgs(args);
                const g = getGame();
                const profile = g.app.store.get().profile;
                if (!profile) return { ok: false, reason: 'no_profile' };
                // 教学前置夹具：只设置步骤，随后仍通过真实 enterCamp/交互推进。
                if (a.tutorialStep && profile.tutorial) {
                    const step = String(a.tutorialStep);
                    if (['welcome', 'controls', 'move', 'attack', 'pickup', 'inspect', 'affixes',
                        'equip', 'socket1', 'socket2', 'runeword', 'furnace', 'cube', 'finish',
                        'done', 'skipped'].indexOf(step) < 0) {
                        return { ok: false, reason: 'bad_tutorial_step' };
                    }
                    profile.tutorial.step = step;
                    profile.tutorial.active = step !== 'done' && step !== 'skipped';
                    if (step === 'furnace' || step === 'cube') profile.tutorial.campLesson = false;
                    g.world.queueSave();
                    g.world.flushSave(true);
                    g.world.refreshUI();
                }
                if (a.fullInventory) g.world.debugInventoryLab();
                if (a.freeInventory && profile.inventory.length) {
                    g.world.dropItem(profile.inventory[profile.inventory.length - 1].id);
                }
                const potionKey = a.kind === 'mp' ? 'mp' : 'hp';
                if (a.fullPotions) profile.potions[potionKey] = TUNING.economy.maxPotions;
                if (a.freePotion) {
                    profile.potions[potionKey] = Math.max(0, (profile.potions[potionKey] || 0) - 1);
                }
                // 通过真实加点入口消耗技能点，供“推荐下一步”验证不再停留在加点分支。
                if (a.spendSkillPoints) {
                    let guard = 0;
                    while (profile.skillPoints > 0 && guard < 60) {
                        let spent = false;
                        for (const skillId of Object.keys(profile.skills || {})) {
                            const before = profile.skillPoints;
                            g.world.useSkillPoint(skillId);
                            if (profile.skillPoints < before) { spent = true; break; }
                        }
                        guard++;
                        if (!spent) break;
                    }
                }
                return {
                    ok: true,
                    inventory: profile.inventory.length,
                    potions: { ...profile.potions },
                    quest: questCompact(g),
                };
            },
            'quest.pending.collect': (args) => {
                const a = parseArgs(args);
                const g = getGame();
                const profile = g.app.store.get().profile;
                if (!profile) return { ok: false, reason: 'no_profile' };
                const pending = profile.quest?.pending || [];
                const pendingId = a.pendingId
                    || (a.kind ? pending.find((entry) => entry.kind === a.kind)?.id : '')
                    || pending[0]?.id
                    || '';
                const result = g.world.claimQuestPending(pendingId);
                lastQuestClaim = {
                    ok: result.ok === true,
                    reason: result.reason || '',
                    pendingId: result.pendingId || '',
                    kind: result.kind || '',
                    pendingCount: result.pendingCount ?? -1,
                    save: result.save ? { ok: result.save.ok !== false, reason: result.save.reason || '' } : null,
                    quest: questCompact(g),
                };
                return lastQuestClaim;
            },
            'quest.reenter': () => {
                const g = getGame();
                const depth = g.app.store.get().run?.depth || 1;
                g.world.enterDungeon(depth);
                const compact = questCompact(g);
                lastQuestReenter = { depth, ...compact };
                return lastQuestReenter;
            },
            'quest.save.fail': (args) => {
                const a = parseArgs(args);
                return setSaveFailure(a.on !== false);
            },
            'quest.interact': (args) => {
                const a = parseArgs(args);
                const uid = a.targetUid || a.uid || (a.repeat ? lastInteract?.targetUid : null);
                lastInteract = getGame().world.requestInteract(a.source || 'test', uid || null);
                return lastInteract;
            },
            'quest.interact.worldclick': (args) => {
                const a = parseArgs(args);
                const g = getGame();
                const run = g.app.store.get().run;
                if (!run) return { ok: false, reason: 'no_run' };
                let x = Number(a.x);
                let y = Number(a.y);
                if (!Number.isFinite(x) || !Number.isFinite(y)) {
                    const list = run.interactables || [];
                    const target = a.latest
                        ? list.slice().reverse().find((entry) => entry.state === 'idle' && entry.available)
                        : list.find((entry) => !a.targetUid || entry.uid === a.targetUid);
                    if (!target) return { ok: false, reason: 'not_found' };
                    x = target.x;
                    y = target.y;
                }
                lastInteract = g.world.tapWorld(x, y);
                return lastInteract;
            },
            /** 真实点击现有触屏交互按钮：复用其 PointerEvent 绑定与主循环采样。 */
            'quest.interact.button': async () => {
                const btn = document.querySelector('#de-pickup-btn');
                if (!btn) return { ok: false, reason: 'missing_button' };
                const rect = btn.getBoundingClientRect();
                if (!rect.width || !rect.height) return { ok: false, reason: 'hidden_button' };
                const win = window;
                const x = rect.left + rect.width / 2;
                const y = rect.top + rect.height / 2;
                const fire = (type) => btn.dispatchEvent(new win.PointerEvent(type, {
                    bubbles: true,
                    cancelable: true,
                    composed: true,
                    pointerId: 11,
                    pointerType: 'touch',
                    isPrimary: true,
                    button: 0,
                    buttons: type === 'pointerup' ? 0 : 1,
                    clientX: x,
                    clientY: y,
                }));
                fire('pointerdown');
                fire('pointerup');
                // 让主循环消费一次真实输入采样，营地/地牢动作才可能已提交。
                await sleep(180);
                return {
                    ok: true,
                    visible: btn.classList.contains('is-visible'),
                    x: Math.round(x),
                    y: Math.round(y),
                };
            },
            'quest.interact.fixture': (args) => addInteractFixture(getGame(), parseArgs(args)),
            'quest.interact.scenario': () => runInteractScenario(getGame()),
            'quest.interact.enter': (args) => {
                const a = parseArgs(args);
                const g = getGame();
                g.app.events.emit('game:enterDungeon', { depth: Number(a.depth) || 1 });
                return g.world.snapshot();
            },
            'quest.interact.menu': () => {
                const g = getGame();
                g.world.toMenu();
                return g.world.snapshot();
            },
            /** 旧传送门路径：真实 exitActive + 站位后走 requestInteract 选择并 descend。 */
            'quest.portal.once': () => {
                const g = getGame();
                const run = g.app.store.get().run;
                if (!run) return { ok: false, reason: 'no_run' };
                if (run.quests?.mode === QUEST_MODE.FULL && run.cleared !== true) {
                    return { ok: false, reason: 'floor_not_cleared' };
                }
                const depthBefore = run.depth;
                run.exitActive = true;
                const p = run.player;
                p.x = run.map.exit.x;
                p.y = run.map.exit.y;
                run.camera.x = p.x;
                run.camera.y = p.y;
                g.world.updatePrompt(run);
                const result = g.world.requestInteract('test');
                lastPortal = {
                    depthBefore,
                    depthAfter: g.app.store.get().run?.depth || 0,
                    entered: g.app.store.get().run !== run,
                    resultKind: result?.kind || '',
                    resultReason: result?.reason || '',
                };
                return lastPortal;
            },
            /** 真实死亡入口：验证对象随 run 结束清理；只用于匿名测试槽。 */
            'quest.interact.death': () => {
                const g = getGame();
                const run = g.app.store.get().run;
                if (!run) return { ok: false, reason: 'no_run' };
                g.world.playerDeath(run);
                return {
                    ok: true,
                    objects: run.interactables.length,
                    ended: run.quests?.ended === true,
                    screen: g.app.store.get().screen,
                };
            },
            'quest.regression.run': () => {
                try {
                    regression = runQuestSystemsRegression();
                } catch (error) {
                    console.error('[quest.regression]', error?.stack || String(error));
                    regression = {
                        assertions: 0,
                        failures: 1,
                        failedCases: `exception:${error?.name || 'Error'}:${String(error?.message || '').slice(0, 160)}`,
                        cases: 0,
                        source: 'quest-systems-domain',
                    };
                }
                // 失败清单写进浏览器控制台，便于验收任务直接读取；不影响断言结果。
                console.warn('[quest.regression.result]', JSON.stringify({
                    assertions: regression.assertions,
                    failures: regression.failures,
                    failedCases: regression.failedCases,
                }));
                // 预览诊断出口：不参与业务，只让自测 evaluate 能读到失败用例。
                if (typeof window !== 'undefined') window.__QUEST_REGRESSION_LAST__ = regression;
                return regression;
            },
            /* S04：可行走营地的真实区域/移动/站点/往返动作。 */
            'camp.enter': async (args) => {
                const a = parseArgs(args);
                const g = getGame();
                if (!g.app.store.get().profile) return { ok: false, reason: 'no_profile' };
                const result = campEnterReal(g, a.source || 'test');
                await waitLoadingReady(15000);
                return result;
            },
            'camp.suspend': async () => {
                const g = getGame();
                const w = g.world;
                if (!w.world.profile) return { ok: false, reason: 'no_profile' };
                if (!w.world.run) {
                    w.enterDungeon(1);
                    await waitLoadingReady(15000);
                }
                const result = campEnterReal(g, 'panel');
                await waitLoadingReady(15000);
                return result;
            },
            'camp.walk': (args) => campWalk(getGame(), parseArgs(args)),
            /** 真实触屏移动证据：记录位置与输入启停，再让 Playwright 摇杆手势驱动。 */
            'camp.touch.capture': () => {
                const g = getGame();
                const camp = g.app.store.get().camp;
                const controls = g.input?.controls;
                lastCampTouch = camp ? {
                    x: camp.player.x,
                    y: camp.player.y,
                    paused: controls?.paused === true,
                    hostPaused: controls?.hostPaused === true,
                    enabled: controls?.enabled === true,
                } : null;
                return lastCampTouch
                    ? { ok: true, x: Math.round(lastCampTouch.x), y: Math.round(lastCampTouch.y), paused: lastCampTouch.paused, enabled: lastCampTouch.enabled }
                    : { ok: false, reason: 'no_camp' };
            },
            'camp.touch.compare': () => {
                const g = getGame();
                const camp = g.app.store.get().camp;
                const controls = g.input?.controls;
                const before = lastCampTouch;
                const moved = before && camp
                    ? Math.hypot(camp.player.x - before.x, camp.player.y - before.y)
                    : 0;
                lastCampAction = {
                    action: 'touch.move',
                    ok: moved > 2,
                    reason: moved > 2 ? '' : 'not_moved',
                    moved: Math.round(moved),
                    paused: controls?.paused === true,
                    hostPaused: controls?.hostPaused === true,
                    enabled: controls?.enabled === true,
                };
                return { ...lastCampAction };
            },
            'camp.stand': (args) => {
                const a = parseArgs(args);
                const g = getGame();
                const id = a.station || a.id || 'campfire';
                const ok = campStand(g, id);
                const state = campStateCompact(g);
                lastCampAction = {
                    action: `stand:${id}`,
                    ok: ok && state.nearStation === id,
                    reason: ok ? state.nearStation : 'no_spot',
                    near: state.nearStation,
                };
                return { ...lastCampAction, state };
            },
            'camp.station': (args) => {
                const a = parseArgs(args);
                const id = a.station || a.id || 'merchant';
                return campInteractReal(getGame(), id);
            },
            'camp.tap': (args) => {
                const a = parseArgs(args);
                return campTapReal(getGame(), a.station || a.id || 'merchant');
            },
            'camp.close': () => campCloseReal(getGame()),
            'camp.resume': async () => {
                const g = getGame();
                const result = g.world.resumeRun();
                await waitLoadingReady(15000);
                const state = campStateCompact(g);
                lastCampAction = { action: 'resume', ok: result.ok === true, reason: result.reason || '', depth: state.depth, state };
                return lastCampAction;
            },
            'camp.enterDungeon': async (args) => {
                const a = parseArgs(args);
                const g = getGame();
                const previousRunId = g.app.store.get().run?.runId || '';
                g.world.enterDungeon(Number(a.depth) || 1);
                await waitLoadingReady(15000);
                const state = campStateCompact(g);
                lastCampAction = {
                    action: 'enterDungeon',
                    ok: state.area === 'dungeon' && !!state.runId,
                    reason: state.area,
                    depth: state.depth,
                    runId: state.runId,
                    previousRunId,
                    rebuilt: !!previousRunId && previousRunId !== state.runId,
                };
                return { ...lastCampAction, state };
            },
            /** 确定性的真实击杀推进：1HP 普通怪走 damageMonster → killMonster → 事实/奖励链。 */
            'camp.side.kill': async () => {
                const g = getGame();
                const w = g.world;
                const run = ensurePlayable(g);
                if (!run) return { ok: false, reason: 'no_run' };
                const profile = g.app.store.get().profile;
                if (profile?.tutorial?.active) w.tutorial.skip();
                let side = findSideTarget(run);
                let guard = 0;
                while (side && side.state === 'accepted' && guard < 20) {
                    const p = run.player;
                    const target = w.createMonster(MONSTERS[0], p.x + 48 + (guard % 3) * 12, p.y, run.depth, 'normal', w.rng);
                    target.hp = target.maxHp = 1;
                    target.aggroed = false;
                    target.aggroRange = 0;
                    target.speed = 0;
                    target.attackTimer = 1e9;
                    run.monsters.push(target);
                    w.damageMonster(run, target, [{ amount: 99999, element: 'physical' }], { source: 'test' });
                    await sleep(12);
                    side = findSideTarget(run);
                    guard++;
                }
                const state = campStateCompact(g);
                lastCampAction = {
                    action: 'side.kill',
                    ok: state.sideState === 'completed',
                    reason: state.sideState,
                    sideProgress: state.sideProgress,
                    pending: state.pending,
                    rounds: guard,
                };
                return { ...lastCampAction, state };
            },
            /** 真实地牢前态：非满 HP/MP、部分 Boss 血量、地面物、冷却、任务进度与时钟。 */
            'camp.dungeon.prepare': async () => {
                const g = getGame();
                const w = g.world;
                if (!w.world.run || g.app.store.get().area !== 'dungeon') {
                    w.enterDungeon(1);
                }
                await waitLoadingReady(15000);
                const run = g.app.store.get().run;
                if (!run) return { ok: false, reason: 'no_run' };
                const profile = g.app.store.get().profile;
                const p = run.player;
                const hp = Math.max(1, Math.round(run.stats.maxLife * 0.61));
                const mana = Math.max(0, Math.round(run.stats.maxMana * 0.44));
                p.hp = hp;
                p.mana = mana;
                p.invuln = 60000;
                p.attackCd = Math.max(p.attackCd || 0, w.time + 2500);
                run.clockMs = 4321;
                if (run.boss && !run.boss.dead) {
                    run.boss.hp = Math.max(1, Math.round(run.boss.maxHp * 0.57));
                }
                // 现有真实夹具：在脚边放一件可拾取符文，证明挂起后地面物不丢。
                w.debugPickupNearby();
                if (profile?.tutorial?.active) w.tutorial.skip();
                const main = findMainTarget(run);
                const step = (main?.steps || []).find((entry) => entry.group === 'braziers' && !entry.done);
                const object = step?.targetUid
                    ? (run.interactables || []).find((entry) => entry.uid === step.targetUid)
                    : null;
                let interactOk = false;
                if (object) {
                    const stand = findNearSpot(run, object, 70, 14) || findNearSpot(run, object, 100, 14);
                    if (stand) {
                        p.x = stand.x;
                        p.y = stand.y;
                        run.camera.x = stand.x;
                        run.camera.y = stand.y;
                    }
                    const result = w.requestInteract('test', object.uid);
                    interactOk = result?.ok === true;
                }
                await sleep(120);
                const state = campStateCompact(g);
                lastCampAction = {
                    action: 'dungeon.prepare',
                    ok: state.area === 'dungeon' && state.braziers >= 0,
                    reason: '',
                    seed: state.seed,
                    bossHp: state.bossHp,
                    groundItems: state.groundItems,
                    braziers: state.braziers,
                    hp: state.hp,
                    mana: state.mana,
                    clockMs: state.clockMs,
                    interactOk,
                };
                return { ...lastCampAction, state };
            },
            'camp.tomenu': () => {
                const g = getGame();
                g.world.toMenu();
                lastCampAction = { action: 'tomenu', ok: g.app.store.get().screen === 'menu', reason: g.app.store.get().screen };
                return lastCampAction;
            },
            'camp.continue': async (args) => {
                const a = parseArgs(args);
                // 刷新后菜单 DOM 会先于启动首帧挂载；继续游戏必须等真实首帧，
                // 否则会在 boot.js 仍等待菜单帧时提前切走菜单。
                await waitForGameReady(30000);
                const g = getGame();
                g.world.continueGame(Number.isInteger(a.slot) ? a.slot : null);
                await waitLoadingReady(15000);
                const state = campStateCompact(g);
                lastCampAction = {
                    action: 'continue',
                    ok: state.area === 'camp',
                    reason: state.area,
                    gold: state.gold,
                    maxDepth: state.maxDepth,
                };
                return { ...lastCampAction, state };
            },
            'camp.death': () => campDeathReal(getGame()),
            'camp.revive': async () => {
                const result = campReviveReal(getGame());
                await waitLoadingReady(15000);
                return result;
            },
            'camp.drop': () => campDropReal(getGame()),
            /** 营地换装不即时改写挂起 run；恢复时按新装备重算属性并只 clamp。 */
            'camp.equip.probe': () => {
                const g = getGame();
                const w = g.world;
                const profile = g.app.store.get().profile;
                const run = g.app.store.get().run;
                if (!profile || !run || g.app.store.get().area !== 'camp') {
                    return { ok: false, reason: 'need_suspended_run' };
                }
                const campBefore = deriveStats(profile);
                w.debugEquipItem();
                const item = profile.inventory[profile.inventory.length - 1];
                const runBefore = { maxLife: Math.round(run.stats.maxLife), maxMana: Math.round(run.stats.maxMana) };
                w.equip(item?.id);
                const equipped = !!item && profile.equipment?.armor?.id === item.id;
                const campAfter = deriveStats(profile);
                const runWhileCamp = { maxLife: Math.round(run.stats.maxLife), maxMana: Math.round(run.stats.maxMana) };
                const resumed = w.resumeRun();
                const runAfter = { maxLife: Math.round(run.stats.maxLife), maxMana: Math.round(run.stats.maxMana) };
                const campApplied = runAfter.maxLife === Math.round(campAfter.maxLife)
                    && runAfter.maxMana === Math.round(campAfter.maxMana);
                const suspendedUntouched = runWhileCamp.maxLife === runBefore.maxLife
                    && runWhileCamp.maxMana === runBefore.maxMana;
                lastCampAction = {
                    action: 'equip.probe',
                    ok: equipped && suspendedUntouched && resumed.ok === true && campApplied,
                    reason: equipped ? '' : 'equip_failed',
                    equipped,
                    campLife: Math.round(campAfter.maxLife),
                    campMana: Math.round(campAfter.maxMana),
                    campLifeBefore: Math.round(campBefore.maxLife),
                    runLifeWhileCamp: runWhileCamp.maxLife,
                    runLifeBefore: runBefore.maxLife,
                    runLifeAfter: runAfter.maxLife,
                    runManaAfter: runAfter.maxMana,
                    suspendedUntouched,
                    campApplied,
                    hpAfter: Math.round(run.player.hp),
                    maxHpAfter: runAfter.maxLife,
                    notFull: run.player.hp < run.stats.maxLife,
                };
                return lastCampAction;
            },
            /** 记录挂起前/营地停留中的远征状态，供往返后逐字段比较。 */
            'camp.freeze.capture': () => {
                lastCampFreeze = campStateCompact(getGame());
                return lastCampFreeze;
            },
            'camp.freeze.compare': (args) => {
                const a = parseArgs(args);
                const mode = a.mode === 'resume' ? 'resume' : 'camp';
                const before = lastCampFreeze;
                const now = campStateCompact(getGame());
                if (!before) return { ok: false, reason: 'no_capture' };
                // 恢复后主循环会立即开始自然回复：允许极小的回蓝/回血，
                // 但营地停留必须完全冻结，且恢复不得变成免费满血满蓝。
                const hpDelta = now.hp - before.hp;
                const manaDelta = now.mana - before.mana;
                const hpOk = mode === 'resume' ? Math.abs(hpDelta) <= 3 : now.hp === before.hp;
                const manaOk = mode === 'resume' ? Math.abs(manaDelta) <= 3 : now.mana === before.mana;
                const notFullHeal = (before.hp >= before.maxHp || now.hp < now.maxHp)
                    && (before.mana >= before.maxMana || now.mana < now.maxMana);
                const same = {
                    runId: now.runId === before.runId && !!now.runId,
                    seed: now.seed === before.seed,
                    startTime: now.startTime === before.startTime,
                    bossHp: now.bossHp === before.bossHp,
                    bossId: now.bossId === before.bossId,
                    groundItems: now.groundItems === before.groundItems,
                    braziers: now.braziers === before.braziers,
                    sideProgress: now.sideProgress === before.sideProgress,
                    sideState: now.sideState === before.sideState,
                    pending: now.pending === before.pending,
                    hp: hpOk,
                    mana: manaOk,
                    attackCd: now.attackCd === before.attackCd,
                    interactables: now.interactables === before.interactables,
                };
                const clockDelta = now.clockMs - before.clockMs;
                // 营地停留必须完全冻结；恢复后允许真实开跑带来的少量毫秒推进。
                const clockOk = mode === 'camp'
                    ? clockDelta === 0
                    : clockDelta >= 0 && clockDelta < 1500;
                const runRebuilt = now.runId !== before.runId || now.startTime !== before.startTime;
                const failed = Object.keys(same).filter((key) => !same[key]);
                if (!notFullHeal) failed.push('full_heal');
                lastCampAction = {
                    action: `freeze.${mode}`,
                    ok: clockOk && !runRebuilt && notFullHeal && failed.length === 0,
                    reason: failed.join(',') || (clockOk ? '' : 'clock'),
                    clockBefore: before.clockMs,
                    clockAfter: now.clockMs,
                    clockDelta,
                    clockOk,
                    runRebuilt,
                    hpBefore: before.hp,
                    hpAfter: now.hp,
                    hpDelta,
                    manaBefore: before.mana,
                    manaAfter: now.mana,
                    manaDelta,
                    notFullHeal,
                    failed,
                    same,
                    state: now,
                };
                return lastCampAction;
            },
            /** 直接执行 Canvas 2D 营地绘制函数（渲染器回退共用同一 drawGame）。 */
            'camp.canvas.render': async () => {
                const g = getGame();
                const state = g.app.store.get();
                if (!state.camp) return { ok: false, reason: 'no_camp' };
                const { drawGame } = await import('../game/renderer.js');
                const canvas = document.createElement('canvas');
                canvas.width = 844;
                canvas.height = 390;
                const ctx = canvas.getContext('2d');
                if (!ctx) return { ok: false, reason: 'no_2d_context' };
                drawGame(ctx, state, { width: 844, height: 390, deltaMs: 16, topInsetPx: 0 });
                const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
                let lit = 0;
                for (let i = 0; i < data.length; i += 4 * 97) {
                    if (data[i] + data[i + 1] + data[i + 2] > 30) lit++;
                }
                lastCampAction = {
                    action: 'canvas.render',
                    ok: lit > 50,
                    reason: lit > 50 ? '' : 'blank_canvas',
                    litSamples: lit,
                    width: canvas.width,
                    height: canvas.height,
                };
                return lastCampAction;
            },
            /** 只读诊断：确认旧档提示与常量边界；不改当前角色。 */
            'quest.bounds': () => ({
                profileVersion: getGame().app.store.get().profile?.version || 0,
                tutorialEndHint: TUTORIAL_END_HINT,
                entityKeyLimit: QUEST_LIMITS.entityKeyLimit,
                receiptLimit: QUEST_LIMITS.receiptLimit,
                pendingLimit: QUEST_LIMITS.pendingLimit,
            }),
            /* S08：真实职业与系统入口探针，结果由 s08.last 只读投影。 */
            's08.classes': async () => {
                lastS08.classes = await s08ClassMatrix(getGame(), prepareCombat);
                return lastS08.classes;
            },
            's08.systems': async () => {
                lastS08.systems = await s08SystemsProbe(getGame());
                return lastS08.systems;
            },
            's08.slot.start': async (args) => {
                const a = parseArgs(args);
                await waitForGameReady(30000);
                const g = getGame();
                const slot = Math.max(0, Math.min(5, Number.isInteger(a.slot) ? a.slot : 0));
                const classId = ['sorceress', 'paladin', 'berserker', 'druid'].includes(a.classId)
                    ? a.classId : 'sorceress';
                g.world.startNewGame(classId, false, slot);
                await waitLoadingReady(15000);
                const state = g.app.store.get();
                return {
                    ok: state.area === 'camp' && !!state.profile,
                    area: state.area || '',
                    slot: g.world.activeSlot,
                    classId: state.profile?.classId || '',
                    tutorialActive: state.profile?.tutorial?.active === true,
                };
            },
            's08.samples': () => {
                const g = getGame();
                const w = g.world;
                const failures = [];
                let samples = 0;
                for (let depth = 1; depth <= 9; depth++) {
                    for (let i = 0; i < 20; i++) {
                        const seed = 1000 + i * 7919 + depth * 101;
                        let result = null;
                        try {
                            result = w.debugFloorQuestSample(depth, seed);
                        } catch (error) {
                            result = { depth, seed, ok: false, reason: `exception:${error?.name || 'Error'}` };
                        }
                        samples++;
                        if (!result?.ok) failures.push(result);
                    }
                }
                lastS08.samples = {
                    samples,
                    failures: failures.length,
                    ok: samples - failures.length,
                    failureExamples: failures.slice(0, 3).map((entry) => `${entry.depth}:${entry.seed}:${entry.reason || 'failed'}`),
                };
                return lastS08.samples;
            },
        },
        targets: {},
    };
}
