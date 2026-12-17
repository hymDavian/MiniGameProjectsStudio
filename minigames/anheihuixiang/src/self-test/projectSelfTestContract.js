import { registerPreviewSelfTestAdapter, emitPreviewSelfTestEvent } from '../runtime/selfTestAdapter.js';
import { MONSTERS } from '../game/data/monsters.js';
import { bossSpecialDropForDepth } from '../game/data/bossLoot.js';
import { TILE, MAP_W, markVisibility, isWalkable, hasLineOfSight } from '../game/dungeon.js';
import { walletAmount, walletEntitlement } from '../game/payments.js';
import { addExperience, addToInventory, deriveStats, expToNext, sanitizeProfile, stashCapacity } from '../game/player.js';
import { canEquip, createEquipment, createSetItem, createUniqueItem, durabilityStatus, sanitizeItem, canRerollAffixes, affixRerollCost } from '../game/itemFactory.js';
import { BASE_BY_KEY, SETS, UNIQUES } from '../game/data/items.js';
import { RARITIES, formatStat } from '../game/data/core.js';
import { EMBER_MAX_LEVEL, emberProgress } from '../game/ember.js';
import { WEEKLY_GOALS, weeklyRemainingMs, weeklyTheme } from '../game/weeklyRift.js';
import { CHALLENGE_BOARDS, localChallengeRecords } from '../game/challengeBoards.js';
import { challengeForDepth } from '../game/challengeAffixes.js';
import { eventSnapshot } from '../game/events.js';
import {
    createEchoHandbook, echoPoints, echoSummary, sanitizeEchoHandbook,
} from '../game/echoHandbook.js';
import { sanitizeTutorial, TUTORIAL_BASICS_STEPS, TUTORIAL_CRAFT_STEPS } from '../game/tutorialState.js';
import { createRng, makeSeed } from '../game/rng.js';
import { getClass } from '../game/data/classes.js';
import { blessingEligibleForClass } from '../game/blessings.js';
import { BLESSINGS } from '../game/data/blessings.js';
import { RADAR_RANGE, projectRadar, radarBossMode } from '../game/radar.js';
import { loadingSnapshot } from '../game/loading.js';
import { createStackSystemsTestContract } from './stackSystemsContract.js';
import { createAudioTestContract } from './audioContract.js';
import { createQuestSystemsTestContract } from './questSystemsContract.js';
import { stackCount } from '../game/stackInventory.js';

// 与游戏渲染共用 index.html 先加载的同一份本地 Three.js 实例。
const THREE = window.THREE;
if (!THREE) throw new Error('THREE_NOT_LOADED: 本地 Three.js 脚本未先于游戏模块执行');
const { Box3, Vector3 } = THREE;

const NON_FATAL_CONTRACT_ERRORS = new Set([
    'invalid_self_test_capability_name',
    'duplicate_self_test_capability_name',
]);

function game() {
    const g = window.__DARK_ECHO__;
    if (!g) throw new Error('game_not_ready');
    return g;
}

/** 预览夹具可能在首屏绘制完成前被调用；在夹具内部自行等待真实实例与首帧就绪。 */
async function waitForGameReady(timeoutMs = 15000) {
    const started = Date.now();
    while (Date.now() - started < timeoutMs) {
        if (window.__DARK_ECHO__?.app && window.__DARK_ECHO_READY__ === true) return game();
        await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error('game_not_ready');
}

/** 进入地牢/营地后的首帧加载会暂停输入；测试动作前等到真实加载结束。 */
async function waitLoadingSettled(timeoutMs = 12000) {
    const started = Date.now();
    while (Date.now() - started < timeoutMs) {
        const snapshot = loadingSnapshot();
        if (!snapshot.blocking && !snapshot.active) return true;
        await new Promise((resolve) => setTimeout(resolve, 50));
    }
    return false;
}

function playerProjectiles() {
    const run = window.__DARK_ECHO__?.world?.world?.run;
    return (run?.projectiles || []).filter((p) => p.owner === 'player');
}

function parseArgs(args) {
    if (!args) return {};
    if (typeof args === 'object') return args;
    if (typeof args === 'string') {
        try { return JSON.parse(args); } catch { return {}; }
    }
    return {};
}

/** 封闭预览夹具：只准备地形和普通敌人，攻击必须由真实主循环触发。 */
export function prepareCombat(args) {
    const a = parseArgs(args);
    const g = game();
    const classId = a.classId || a.classid;
    g.world.debugStart(['sorceress', 'paladin', 'berserker', 'druid'].includes(classId) ? classId : 'sorceress');
    // 此夹具验证正常远征战斗，不验证新角色教学；不写入教学完成标志。
    g.app.store.get().profile.tutorial = null;
    // S04 起新角色先进入营地；战斗夹具需要真实第 1 层远征，不能假设 run 已存在。
    if (g.app.store.get().area === 'camp') g.world.enterDungeon(1);
    const run = g.app.store.get().run;
    if (!run) throw new Error('combat_fixture_no_run');
    const p = run.player;
    p.x = p.y = 32.5 * TILE;
    p.facing = { x: 1, y: 0 };
    run.camera.x = p.x;
    run.camera.y = p.y;
    run.startPlayerX = p.x;
    run.startPlayerY = p.y;
    run.map.tiles.fill(0);
    for (let y = 22; y <= 42; y++) {
        for (let x = 22; x <= 42; x++) run.map.tiles[y * MAP_W + x] = 1;
    }
    run.map.torches = [];
    run.map.decor = [];
    run.map.explored.fill(0);
    run.monsters = [];
    run.boss = null;
    run.effects = [];
    run.floating = [];
    run.projectiles = [];
    run.allies = [];
    run.basicAttackCount = 0;
    run.lastBasicAttack = null;
    p.attackCd = g.world.time + 180;
    const mode = a.mode || 'near';
    const positions = mode === 'empty' ? [] : mode === 'offscreen' ? [[0, 9 * TILE]]
        : mode === 'blocked' ? [[0, -140]]
        : mode === 'rangeout' ? [[-120, 0]]
        : mode === 'ranged' ? [[0, -145], [-130, 0]] : [[0, 65], [-50, 0]];
    for (const [dx, dy] of positions) {
        if (!isWalkable(run.map, p.x + dx, p.y + dy, 16)) throw new Error('combat_fixture_unwalkable');
        const m = g.world.createMonster(MONSTERS[0], p.x + dx, p.y + dy, 1, 'normal', g.world.rng);
        m.speed = 0;
        m.aggroed = false;
        m.aggroRange = 0;
        m.hp = m.maxHp = 10000;
        run.monsters.push(m);
    }
    if (mode === 'blocked') run.map.tiles[31 * MAP_W + 32] = 0;
    markVisibility(run.map, p.x, p.y, run.stats.revealRadius);
    run.combatFixture = { nearId: run.monsters[run.monsters.length - 1]?.id || '' };
    g.world.notify();
    return { classId: g.app.store.get().profile.classId, mode, monsters: run.monsters.length };
}

/** 合法十级前态；技能仍全部由界面加点，伤害仍由真实战斗循环结算。 */
function prepareSkills(classId) {
    prepareCombat({ classId, mode: 'empty' });
    const g = game();
    const profile = g.app.store.get().profile;
    const run = g.app.store.get().run;
    let levels = 0;
    while (profile.level < 10) levels += addExperience(profile, expToNext(profile.level));
    g.world.levelUp(run, levels);
    const p = run.player;
    const positions = [[-96, 0], [-240, 0], [0, -96], [128, 32]];
    for (const [dx, dy] of positions) {
        const m = g.world.createMonster(MONSTERS[0], p.x + dx, p.y + dy, 1, 'normal', g.world.rng);
        m.speed = 0;
        m.aggroRange = 0;
        m.hp = m.maxHp = 10000;
        run.monsters.push(m);
    }
    run.map.tiles[31 * MAP_W + 32] = 0;
    markVisibility(run.map, p.x, p.y, run.stats.revealRadius);
    g.world.notify();
    return { level: profile.level, skillPoints: profile.skillPoints };
}

function rectsOverlap(a, b) {
    return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

/**
 * 项目自测契约：只暴露真实业务入口的语义动作与只读观察。
 * 不直接改生命、分数、胜负，也不创建测试专用通关路径。
 */
export function createProjectSelfTestContract() {
    const stackContract = createStackSystemsTestContract(game);
    const audioContract = createAudioTestContract(game);
    const questContract = createQuestSystemsTestContract(game, { prepareCombat });
    return {
        observations: {
            // 随机事件房：只读事件类型、对象存活与交互后提示状态。
            'event.summary': () => {
                const g = game();
                const state = g.app.store.get();
                const run = state.run;
                const snap = eventSnapshot(run);
                const prompt = g.world.world.view.prompt || '';
                return {
                    has: snap.has,
                    id: snap.id,
                    name: snap.name,
                    depth: snap.depth,
                    objects: snap.objects,
                    active: snap.active,
                    resolved: snap.resolved,
                    outcome: snap.outcome,
                    choice: snap.choice,
                    goldGain: snap.goldGain,
                    itemName: snap.itemName,
                    gold: state.profile?.gold || 0,
                    groundItems: run?.groundItems?.length || 0,
                    rewarded: snap.goldGain > 0 || !!snap.itemName,
                    promptHasEvent: !!snap.name && prompt.includes(snap.name),
                    prompt,
                };
            },
            // 营地页签：确认远征内容已拆分，且每个页签只显示对应区块。
            'camp.tabs': () => {
                const g = game();
                const panel = typeof document !== 'undefined'
                    ? document.querySelector('[data-ui-id="panel.camp"]') : null;
                const visible = (uiId) => {
                    const el = panel ? panel.querySelector(`[data-ui-id="${uiId}"]`) : null;
                    if (!el) return false;
                    const rect = el.getBoundingClientRect();
                    return rect.width > 0 && rect.height > 0;
                };
                return {
                    panel: g.app.store.get().ui.openPanel || '',
                    current: g.ui?.local?.campTab || '',
                    tabs: panel ? [...panel.querySelectorAll('[data-action="campTab"]')]
                        .map((node) => node.dataset.tab || '') : [],
                    gateVisible: visible('camp.gate'),
                    questVisible: visible('camp.expedition.quest'),
                    pendingVisible: visible('camp.pendingList'),
                    growthVisible: visible('camp.growth'),
                    weeklyVisible: visible('camp.weeklyRift'),
                    emberVisible: visible('camp.emberLevel'),
                    resumeVisible: visible('camp.resumeCheckpoint'),
                    nextVisible: visible('camp.expedition.next'),
                };
            },
            // 回响手册：只读点数、收集计数、外观装备与 HUD/面板真实渲染。
            'echo.summary': () => {
                const g = game();
                const state = g.app.store.get();
                const sum = echoSummary(state.profile);
                const badge = typeof document !== 'undefined'
                    ? document.querySelector('#de-title-badge') : null;
                const panel = typeof document !== 'undefined'
                    ? document.querySelector('[data-ui-id="panel.camp"]') : null;
                return {
                    points: sum.points,
                    codexCount: sum.codexCount,
                    guardianCount: sum.guardianCount,
                    weeklyCount: sum.weeklyCount,
                    challengeCount: sum.challengeCount,
                    ownedCount: sum.ownedCount,
                    backfilled: sum.backfilled,
                    equippedTitle: sum.equipped.title?.id || '',
                    equippedTitleName: sum.equipped.title?.name || '',
                    equippedFrame: sum.equipped.frame?.id || '',
                    equippedPortal: sum.equipped.portal?.id || '',
                    titleBadgeText: badge?.textContent || '',
                    titleBadgeVisible: !!badge && badge.classList.contains('is-visible'),
                    campTab: g.ui?.local?.campTab || '',
                    panelOpen: state.ui?.openPanel || '',
                    handbookMounted: !!panel?.querySelector('[data-ui-id="echo.summary"]'),
                    handbookRows: panel ? panel.querySelectorAll('[data-ui-id^="echo.item."]').length : 0,
                    handbookBuy: panel ? panel.querySelectorAll('[data-action="echoBuy"]').length : 0,
                    handbookEquip: panel ? panel.querySelectorAll('[data-action="echoEquip"]').length : 0,
                    pointsText: panel?.querySelector('[data-ui-id="echo.points"]')?.textContent || '',
                };
            },
            // 旧档回填：用样本档案核对补算点数，且不补发外观。
            'echo.migration': () => {
                const sample = {
                    itemCodex: { uniques: ['uniq_a', 'uniq_b'], sets: ['set_a'] },
                    bossExclusiveKeys: ['gate_a', 'gate_b'],
                    weekly: { cycleStart: 1000, progress: { floors: 3, bosses: 0, codex: 0 }, claimed: [] },
                    maxDepth: 11,
                    quest: { firstClears: [10] },
                };
                const handbook = sanitizeEchoHandbook(null, sample);
                return {
                    points: handbook.points,
                    expected: 120,
                    codex: handbook.codexKeys.length,
                    guardians: handbook.guardians.length,
                    weekly: handbook.weeklyKeys.length,
                    challenges: handbook.challenges.length,
                    owned: handbook.owned.length,
                    equipped: Object.values(handbook.equipped).filter(Boolean).length,
                    backfilled: handbook.backfilled === true,
                };
            },
            // 旧档真实加载：缺失手册的档案经 sanitizeProfile 补算，不补发外观。
            'echo.legacy': () => {
                const g = game();
                const state = g.app.store.get();
                if (!state.profile) return { ok: false, reason: 'no_profile' };
                const raw = JSON.parse(JSON.stringify(state.profile));
                delete raw.echoHandbook;
                raw.itemCodex = { uniques: ['legacy_u1', 'legacy_u2'], sets: ['legacy_s1'] };
                raw.bossExclusiveKeys = ['legacy_g1', 'legacy_g2'];
                raw.weekly = {
                    version: 1, cycleStart: Date.now(), cycleIndex: 0,
                    progress: { floors: 3, bosses: 0, codex: 0 }, claimed: [],
                };
                raw.maxDepth = 11;
                raw.quest = { ...(raw.quest || {}), firstClears: [10] };
                const loaded = sanitizeProfile(raw);
                const echo = loaded?.echoHandbook;
                const branchesOk = !!loaded && loaded.skillBranches && typeof loaded.skillBranches === 'object';
                const bearOk = !!loaded && loaded.bearEquipment && ['weapon', 'armor', 'boots'].every((k) => k in loaded.bearEquipment);
                return {
                    ok: !!loaded && branchesOk && bearOk && echo?.points >= 120 && echo?.owned.length === 0
                        && echo?.backfilled === true && Object.values(echo?.equipped || {}).every((v) => !v),
                    loaded: !!loaded,
                    points: echo?.points || 0,
                    owned: echo?.owned?.length || 0,
                    backfilled: echo?.backfilled === true,
                };
            },
            // 职业试玩：只读临时试玩状态、木桩与开局落点。
            'classdemo.summary': () => {
                const g = game();
                const state = g.app.store.get();
                const demo = state.demoState;
                const run = state.run;
                const dummy = (run?.monsters || []).find((entry) => entry.demoDummy);
                const saved = typeof window !== 'undefined' ? (window.__PM_CLASS_DEMO__ || null) : null;
                return {
                    active: demo?.active === true,
                    finished: demo?.finished === true,
                    started: saved?.started === true,
                    classId: demo?.classId || saved?.classId || '',
                    remainingMs: Math.round(demo?.remainingMs || 0),
                    casts: demo?.casts || saved?.casts || 0,
                    ticks: demo?.ticks || saved?.ticks || 0,
                    ticksPositive: (demo?.ticks || saved?.ticks || 0) > 0,
                    castsPositive: (demo?.casts || saved?.casts || 0) > 0,
                    dummyPresent: !!dummy || saved?.dummyPresent === true,
                    dummyHp: Math.round(dummy?.hp || 0),
                    dummyMaxHp: Math.round(dummy?.maxHp || 0),
                    state: g.app.state.state,
                    area: state.area || '',
                    depth: run?.depth || saved?.depth || 0,
                    draft: !!state.ui.blessingDraft,
                    tutorialStep: state.profile?.tutorial?.step || '',
                };
            },
            // 两段式教学：当前阶段、步数、跳过结果与迁移样本。
            'tutorial.split.summary': () => {
                const g = game();
                const state = g.app.store.get();
                const t = state.profile?.tutorial;
                const saved = typeof window !== 'undefined' ? (window.__PM_TUTORIAL_SPLIT__ || null) : null;
                return {
                    ok: saved?.ok === true,
                    active: t?.active === true,
                    step: t?.step || '',
                    phase: t?.phase || '',
                    basicsDone: t?.basicsDone === true,
                    craftDone: t?.craftDone === true,
                    basicsSteps: TUTORIAL_BASICS_STEPS.length,
                    craftSteps: TUTORIAL_CRAFT_STEPS.length,
                    earned: t?.earned === true,
                    rewardDelta: saved?.rewardDelta ?? 0,
                    goldDelta: saved?.goldDelta ?? 0,
                };
            },
            'tutorial.migration': () => {
                const base = { version: 1, active: true, earned: false, ids: {}, received: {}, consumed: {} };
                const done = sanitizeTutorial({ ...base, step: 'done', active: false });
                const craft = sanitizeTutorial({ ...base, step: 'socket1' });
                const early = sanitizeTutorial({ ...base, step: 'welcome' });
                return {
                    doneActive: done?.active === true,
                    doneBasics: done?.basicsDone === true,
                    doneCraft: done?.craftDone === true,
                    craftPhase: craft?.phase || '',
                    craftBasics: craft?.basicsDone === true,
                    craftStep: craft?.step || '',
                    earlyStep: early?.step || '',
                };
            },
            // 预览桥按声明顺序截断能力（约 100 项）：回响祝福与特效观察放在最前。
            'blessing.summary': () => {
                const g = game();
                const s = g.world.snapshot();
                const death = g.app.store.get().ui.death;
                return {
                    area: s.area,
                    depth: s.depth,
                    count: s.blessingCount,
                    ids: s.blessingIds,
                    ranks: s.blessingRanks,
                    shrines: s.blessingShrines,
                    draftOpen: s.blessingDraftOpen,
                    panelOpen: s.blessingPanelOpen,
                    openPanel: s.openPanel,
                    runGuardActive: s.runGuardActive,
                    deathBlessings: death?.blessings?.count || 0,
                    deathNew: death?.blessingNew || 0,
                };
            },
            // 首局黄金十分钟：只读读取里程碑、保底掉落与初始祝福候选稀有度。
            'opening.summary': () => {
                const g = game();
                const s = g.world.snapshot();
                const run = g.app.store.get().run;
                const draft = g.app.store.get().ui.blessingDraft;
                const firstItem = run?.openingFirstMagic?.groundId
                    ? (run.groundItems || []).find((entry) => entry.id === run.openingFirstMagic.groundId)?.item || null
                    : null;
                return {
                    milestoneFirstMagic: s.milestones?.firstMagicDrop === true,
                    milestoneFirstBlessing: s.milestones?.firstBlessing === true,
                    milestoneFirstGuardian: s.milestones?.firstGuardian === true,
                    firstMagic: run?.openingFirstMagic?.name || '',
                    firstMagicRarity: run?.openingFirstMagic?.rarity || '',
                    firstMagicReq: firstItem?.req || 0,
                    firstMagicUsable: firstItem
                        ? canEquip(firstItem, g.app.store.get().profile.classId, s.level || 1).ok
                        : false,
                    guardian: run?.openingGuardian?.name || '',
                    guardianRarity: run?.openingGuardian?.rarity || '',
                    guardianShown: s.openingGuardianShown,
                    draftGuarantee: run?.openingDraft?.guarantee || draft?.guaranteeRarity || '',
                    draftRarities: run?.openingDraft?.rarities
                        || (draft?.options || []).map((opt) => opt.rarity),
                    draftHasRare: run?.openingDraft?.hasRare === true || (draft?.options || []).some((opt) => (
                        ['rare', 'epic', 'legendary'].includes(opt.rarity)
                    )),
                };
            },
            'checkpoint.summary': () => {
                const w = game().app.store.get();
                const run = w.run;
                const cp = w.runCheckpoint;
                return {
                    checkpointDepth: cp?.depth || 0,
                    checkpointSource: cp?.source || '',
                    checkpointBlessings: cp?.blessingCount || 0,
                    checkpointSavedAt: cp?.savedAt || 0,
                    runDepth: run?.depth || 0,
                    runSeed: run?.seed || 0,
                    runBlessings: run?.blessings ? run.blessings.instances.length : 0,
                    checkpointSpent: run?.checkpointSpent === true,
                    area: w.area || '',
                    openPanel: w.ui.openPanel || '',
                    gold: w.profile?.gold || 0,
                    inventory: w.profile?.inventory.length || 0,
                };
            },
            // 装备详情词缀行：读取真实 DOM，统计同一属性文本是否仍重复。
            'stats.merge.summary': () => {
                const detail = document.querySelector('[data-ui-id="inventory.detail"]');
                if (!detail) return { ready: false, total: 0, duplicateCount: 0, lines: '' };
                const texts = Array.from(detail.querySelectorAll('.de-item-line'))
                    .map((node) => node.textContent.trim())
                    .filter((text) => text && text.charAt(0) === '+');
                const seen = new Map();
                let duplicateCount = 0;
                for (const text of texts) {
                    const key = text.replace(/^\+?[-0-9.]+/, '');
                    seen.set(key, (seen.get(key) || 0) + 1);
                }
                for (const count of seen.values()) if (count > 1) duplicateCount += count - 1;
                // 与业务真源对照：同一属性必须只出现一次，且文本等于合并后的总值。
                const g = game();
                const selectedId = g.ui?.local?.selectedItemId;
                const item = (g.app.store.get().profile?.inventory || []).find((entry) => entry.id === selectedId);
                const merged = new Map();
                for (const entry of [...(item?.affixes || []), ...(item?.mods || [])]) {
                    if (!entry?.stat || typeof entry.value !== 'number') continue;
                    merged.set(entry.stat, (merged.get(entry.stat) || 0) + entry.value);
                }
                const expected = [...merged.entries()]
                    .filter(([, value]) => value)
                    .map(([stat, value]) => formatStat(stat, value));
                const domSet = new Set(texts);
                const mergedOk = expected.length > 0
                    && expected.every((text) => domSet.has(text))
                    && texts.length === expected.length;
                return {
                    ready: true,
                    total: texts.length,
                    duplicateCount,
                    mergedOk,
                    lines: texts.join('|').slice(0, 300),
                };
            },
            // 词缀重铸：读取当前选中装备、费用与按钮状态。
            'reroll.summary': () => {
                const g = game();
                const state = g.app.store.get();
                const p = state.profile;
                const selectedId = g.ui?.local?.selectedItemId;
                const item = (p?.inventory || []).find((entry) => entry.id === selectedId) || null;
                const button = document.querySelector('[data-ui-id="inventory.rerollItem"]');
                return {
                    gold: p?.gold || 0,
                    panel: state.ui.openPanel || '',
                    area: state.area || '',
                    itemId: item?.id || '',
                    rarity: item?.rarity || '',
                    baseKey: item?.baseKey || '',
                    eligible: item ? canRerollAffixes(item) : false,
                    cost: item ? affixRerollCost(item) : 0,
                    button: button ? 1 : 0,
                    disabled: button ? (button.disabled ? 1 : 0) : -1,
                };
            },
            // 拾烬者等级：只读等级/经验、加成与营地卡片是否真实渲染。
            'ember.summary': () => {
                const g = game();
                const state = g.app.store.get();
                const p = state.profile;
                if (!p) return { level: 0, xp: 0, current: 0, span: 0, pct: 0, max: false, maxLevel: EMBER_MAX_LEVEL, goldFind: 0, magicFind: 0, campCard: 0, panel: '' };
                const prog = emberProgress(p);
                const stats = deriveStats(p, { buffs: [] });
                return {
                    level: prog.level,
                    xp: prog.xp,
                    current: prog.current,
                    span: prog.span,
                    pct: prog.pct,
                    max: prog.max,
                    maxLevel: EMBER_MAX_LEVEL,
                    goldFind: Math.round(stats.goldFind || 0),
                    magicFind: Math.round(stats.magicFind || 0),
                    campCard: document.querySelectorAll('[data-ui-id="camp.emberLevel"]').length,
                    panel: state.ui.openPanel || '',
                };
            },
            // 周常裂隙：只读目标进度、主题、领取状态与营地卡片。
            'weekly.summary': () => {
                const g = game();
                const state = g.app.store.get();
                const p = state.profile;
                if (!p || !p.weekly) return { hasState: false, gold: p?.gold || 0, floors: 0, bosses: 0, codex: 0, claimedFloors: 0, card: 0, claimButtons: 0, panel: '' };
                const theme = weeklyTheme(p.weekly);
                const stats = deriveStats(p, { buffs: [] });
                const claimed = p.weekly.claimed || [];
                return {
                    hasState: true,
                    gold: p.gold || 0,
                    themeId: theme.id,
                    goldFind: Math.round(stats.goldFind || 0),
                    magicFind: Math.round(stats.magicFind || 0),
                    remainingMs: weeklyRemainingMs(p),
                    floors: p.weekly.progress?.floors || 0,
                    bosses: p.weekly.progress?.bosses || 0,
                    codex: p.weekly.progress?.codex || 0,
                    claimedFloors: claimed.includes('floors') ? 1 : 0,
                    goals: WEEKLY_GOALS.map((goal) => ({
                        id: goal.id,
                        progress: p.weekly.progress?.[goal.kind] || 0,
                        target: goal.target,
                        claimed: claimed.includes(goal.id),
                    })),
                    card: document.querySelectorAll('[data-ui-id="camp.weeklyRift"]').length,
                    claimButtons: document.querySelectorAll('[data-ui-id^="weekly.claim."]').length,
                    panel: state.ui.openPanel || '',
                };
            },
            // 挑战榜：只读平台成绩、最近提交状态与营地页面真实渲染。
            'challenge.records': () => {
                const g = game();
                const state = g.app.store.get();
                const lb = state.ui.leaderboard || {};
                const local = localChallengeRecords(state.profile, state.run);
                const panel = typeof document !== 'undefined'
                    ? document.querySelector('[data-ui-id="panel.camp"]') : null;
                const text = panel?.querySelector('[data-ui-id="camp.challenge.status"]')?.textContent || '';
                return {
                    panel: state.ui.openPanel || '',
                    tab: g.ui?.local?.campTab || '',
                    maxDepth: local.maxDepth,
                    bestBlessings: local.bestBlessings,
                    currentBlessings: local.currentBlessings,
                    supported: lb.supported,
                    loading: lb.loading === true,
                    loadedAt: lb.loadedAt || 0,
                    error: lb.error || '',
                    submitting: lb.submitting === true,
                    opening: lb.opening || '',
                    lastSubmit: lb.lastSubmit || null,
                    lastSubmitStatus: lb.lastSubmit?.status || '',
                    lastSubmitMessage: lb.lastSubmit?.message || '',
                    lastSubmitBoards: Array.isArray(lb.lastSubmit?.boards) ? lb.lastSubmit.boards.join(',') : '',
                    lastOpenId: lb.lastOpen?.boardId || '',
                    lastOpenOk: lb.lastOpen?.ok === true,
                    lastOpenMessage: lb.lastOpen?.message || '',
                    scores: CHALLENGE_BOARDS.map((board) => {
                        const entry = lb.myScores?.[board.id] || null;
                        return {
                            id: board.id,
                            ok: entry?.ok === true,
                            score: entry?.score?.score ?? null,
                            display: entry?.score?.scoreDisplay || '',
                            rank: entry?.score?.rank ?? null,
                            error: entry?.ok === false ? (entry.message || '') : '',
                        };
                    }),
                    cards: panel ? panel.querySelectorAll('[data-ui-id^="camp.challenge."]').length : 0,
                    openButtons: panel ? panel.querySelectorAll('[data-action="challengeOpen"]').length : 0,
                    note: text.slice(0, 260),
                };
            },
            // 挑战层词缀：只读本层词缀、HUD 文本与玩家加成。
            'challenge.summary': () => {
                const g = game();
                const state = g.app.store.get();
                const run = state.run;
                if (!run) return { active: false, depth: 0, id: '', name: '', hud: '', goldFind: 0, magicFind: 0, monsters: 0, bossHp: 0, panel: '' };
                const affix = run.challenge || null;
                return {
                    active: !!affix,
                    depth: run.depth,
                    id: affix?.id || '',
                    name: affix?.name || '',
                    desc: affix?.desc || '',
                    hud: document.querySelector('#de-depth')?.textContent || '',
                    goldFind: Math.round(run.stats?.goldFind || 0),
                    magicFind: Math.round(run.stats?.magicFind || 0),
                    monsters: run.monsters?.length || 0,
                    bossHp: run.boss?.maxHp || 0,
                    panel: state.ui.openPanel || '',
                };
            },
            // 装备图鉴：只读统计数据、加成与面板是否真实渲染。
            'collection.summary': () => {
                const g = game();
                const state = g.app.store.get();
                const p = state.profile;
                const codex = p?.itemCodex || { uniques: [], sets: [] };
                const stats = p ? deriveStats(p, { buffs: [] }) : null;
                return {
                    total: (codex.uniques?.length || 0) + (codex.sets?.length || 0),
                    uniques: codex.uniques?.length || 0,
                    sets: codex.sets?.length || 0,
                    goldFind: Math.round(stats?.goldFind || 0),
                    panel: state.ui.openPanel || '',
                    domUniques: document.querySelectorAll('[data-ui-id^="collection.unique."]').length,
                    domBonuses: document.querySelectorAll('[data-ui-id^="collection.bonus."]').length,
                };
            },
            // 支线多目标（SID03 三座火盆）：已交互对象不得继续可交互或保留目标指引。
            'side.brazier.summary': () => {
                const g = game();
                const run = g.app.store.get().run;
                const side = (run?.quests?.targets || []).find((entry) => entry.templateId === 'SID03');
                if (!side) return { hasSide: false, state: '', progress: 0, total: 0, done: 0, doneAvailable: 0, idleAvailable: 0, doneMarker: false, markerCount: 0 };
                const objects = (run?.interactables || []).filter((entry) => entry.role === 'side' && entry.ownerQuestUid === side.uid);
                const doneObjects = objects.filter((entry) => entry.state === 'done');
                g.ui?.updateTargetMarkers?.();
                let doneMarker = false;
                for (const object of doneObjects) {
                    const projected = g.ui?.projectScreen?.(run, object.x, object.y, 1.7);
                    if (!projected?.visible) continue;
                    for (const node of (g.ui?.local?.markerNodes || new Map()).values()) {
                        if (node?.dataset?.markerKind !== 'side') continue;
                        const left = parseFloat(node.style.left);
                        const top = parseFloat(node.style.top);
                        if (Number.isFinite(left) && Number.isFinite(top)
                            && Math.hypot(left - projected.x, top - projected.y) < 28) {
                            doneMarker = true;
                        }
                    }
                }
                const step = side.steps?.[0] || {};
                return {
                    hasSide: true,
                    state: side.state || '',
                    progress: step.progress || 0,
                    required: step.required || 0,
                    total: objects.length,
                    done: doneObjects.length,
                    doneAvailable: doneObjects.filter((entry) => entry.available === true).length,
                    idleAvailable: objects.filter((entry) => entry.state === 'idle' && entry.available === true).length,
                    doneMarker,
                    markerCount: g.ui?.markerSnapshot?.().count || 0,
                };
            },
            'death.summary': () => {
                const g = game();
                const w = g.app.store.get();
                const run = w.run;
                const quote = w.ui.death?.revive || (run ? g.world.reviveQuote(run, w.profile) : null);
                const last = run?.lastRevive || null;
                const button = typeof document !== 'undefined'
                    ? document.querySelector('[data-ui-id="death.reviveGoldBtn"]') : null;
                return {
                    screen: w.screen || '',
                    area: w.area || '',
                    state: g.app.state.state,
                    deathOpen: !!w.ui.death,
                    draftOpen: !!w.ui.blessingDraft,
                    depth: w.ui.death?.depth || w.ui.blessingDraft?.depth || run?.depth || 0,
                    gold: w.profile?.gold || 0,
                    checkpointDepth: w.runCheckpoint?.depth || 0,
                    reviveCost: quote?.cost || 0,
                    reviveAvailable: quote?.available === true,
                    reviveReason: quote?.reason || '',
                    reviveUsed: run?.reviveUsed === true,
                    reviveButton: button ? 1 : 0,
                    reviveButtonDisabled: button ? button.disabled === true : true,
                    reviveNote: typeof document !== 'undefined'
                        ? (document.querySelector('#de-death-revive-note')?.textContent || '') : '',
                    lastRevive: last ? 1 : 0,
                    lastReviveCost: last?.cost || 0,
                    reviveHpOk: !!last && Math.abs(last.hp - Math.ceil(last.maxLife * 0.5)) <= 1,
                    reviveManaOk: !!last && Math.abs(last.mana - Math.floor(last.maxMana * 0.3)) <= 1,
                    hp: run ? Math.round(run.player.hp) : 0,
                    maxHp: run ? Math.round(run.stats?.maxLife || 0) : 0,
                    mana: run ? Math.round(run.player.mana) : 0,
                    maxMana: run ? Math.round(run.stats?.maxMana || 0) : 0,
                    runAlive: !!run && run.player.dead !== true && run.player.hp > 0,
                };
            },
            'boss.exclusive': () => {
                const w = game().app.store.get();
                const run = w.run;
                const profile = w.profile;
                const depth = run?.depth || w.ui.death?.depth || profile?.selectedDepth || 1;
                const mapping = bossSpecialDropForDepth(depth);
                const bossKey = run?.boss?.key || mapping?.bossKey || '';
                const drop = run?.bossExclusive || null;
                const item = drop?.groundId
                    ? (run.groundItems || []).find((entry) => entry.id === drop.groundId)?.item || null
                    : null;
                return {
                    depth,
                    bossKey,
                    expectedName: mapping?.name || '',
                    dropName: drop?.name || '',
                    first: drop?.first === true,
                    rarity: item?.rarity || '',
                    itemBossExclusive: item?.bossExclusive === true,
                    claimed: !!profile?.bossExclusiveKeys?.includes(bossKey),
                    claimedCount: profile?.bossExclusiveKeys?.length || 0,
                    groundItems: run?.groundItems?.length || 0,
                };
            },
            'vfx.summary': () => {
                const impl = game().app.renderer?.impl;
                const parts = impl?.heroParts;
                const monsters = Array.from(impl?.monsters?.values() || []);
                return {
                    aura: parts?.aura?.visible ? 1 : 0,
                    auraFlames: (parts?.auraFlameList || []).filter((flame) => flame.visible).length,
                    shield: parts?.shieldGroup?.visible ? 1 : 0,
                    blood: parts?.bloodGroup?.visible ? 1 : 0,
                    whirl: impl?.whirlFx?.visible ? 1 : 0,
                    effects: impl?.effects?.size || 0,
                    lightning: Array.from(impl?.effects?.values() || []).filter((entry) => entry.type === 'lightning').length,
                    rootFx: monsters.filter((entry) => entry.rootFx?.group?.visible).length,
                    projectiles: impl?.projectiles?.size || 0,
                };
            },
            'vfx.flags': () => {
                const g = game();
                const impl = g.app.renderer?.impl;
                const types = new Set(Array.from(impl?.effects?.values() || []).map((entry) => entry.type).filter(Boolean));
                const last = g.app.store.get().run?.lastEffects || {};
                const now = g.world.time || 0;
                const seen = (type) => types.has(type) || (now - (last[type] ?? -1e9) < 6000);
                return {
                    fireball: seen('fireball_burst') ? 1 : 0,
                    frost: seen('frost_nova') ? 1 : 0,
                    lightning: seen('lightning') ? 1 : 0,
                    holyFire: seen('holy_fire') ? 1 : 0,
                    infernoCone: seen('inferno_cone') ? 1 : 0,
                    magma: seen('magma_burst') ? 1 : 0,
                    thorns: seen('thorns') ? 1 : 0,
                    blizzardGround: seen('blizzard_ground') ? 1 : 0,
                    iceShard: seen('ice_shard') ? 1 : 0,
                };
            },
            // 雷链跨目标回归：按 prepareSkills 的固定怪位读取真实血量，验证非同线目标被串联。
            'chain.hits': () => {
                const run = game().app.store.get().run;
                const hit = (index) => {
                    const m = run?.monsters?.[index];
                    return m && m.hp < m.maxHp ? 1 : 0;
                };
                return { bolt: hit(3), wall: hit(2), near: hit(0), far: hit(1) };
            },
            // 闪现穿墙回归：读取真实施法前后坐标与落点可站立性。
            'blink.result': () => window.__PM_BLINK_RESULT__ || {
                ok: 0, beforeX: 0, afterX: 0, wallRight: 0,
                crossed: 0, walkable: 0, rank: 0,
            },
            // 怪物视野/动画回归：迷雾外整组隐藏，回到视野后真实移动会进入 walk。
            'monster.visibility': () => window.__PM_MONSTER_VIS__ || {
                ok: 0, farTotal: 0, farVisible: 0, farHidden: 0,
                nearVisible: 0, walkSeen: 0, mixerAdvanced: 0,
            },
            // 屏幕外目标指引：只回读真实 marker DOM 的位置，不复制投影算法。
            'hud.marker.layout': () => {
                const g = game();
                const markers = g.ui?.markerSnapshot?.() || {};
                const nodes = g.ui?.local?.markerNodes || new Map();
                const el = g.ui?.el || null;
                const width = Math.max(1, el?.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 1));
                const height = Math.max(1, el?.clientHeight || (typeof window !== 'undefined' ? window.innerHeight : 1));
                let node = nodes.get('ritual0') || null;
                if (!node) {
                    for (const candidate of nodes.values()) {
                        if (candidate?.dataset?.markerKind === 'ritual') { node = candidate; break; }
                    }
                }
                const out = {
                    visible: markers.visible ? 1 : 0,
                    count: markers.count || 0,
                    edge: markers.edge || 0,
                    onscreen: markers.onscreen || 0,
                    ritual: node ? 1 : 0,
                    width,
                    height,
                    left: 0,
                    top: 0,
                    edgeMarker: 0,
                    belowCenter: 0,
                    aboveCenter: 0,
                };
                if (!node) return out;
                const rect = node.getBoundingClientRect();
                const centerX = rect.left + rect.width / 2;
                const centerY = rect.top + rect.height / 2;
                out.left = Math.round(centerX);
                out.top = Math.round(centerY);
                out.edgeMarker = node.classList.contains('is-edge') ? 1 : 0;
                out.belowCenter = centerY > height / 2 ? 1 : 0;
                out.aboveCenter = centerY < height / 2 ? 1 : 0;
                return out;
            },
            ...questContract.observations,
            ...stackContract.observations,
            ...audioContract.observations,
            ...Object.fromEntries([0, 1, 2, 3].map((index) => [`skills.rank.${index}`, () => {
                const p = game().app.store.get().profile;
                return p ? p.skills[getClass(p.classId).skills[index].id] || 0 : 0;
            }])),
            'skills.points': () => game().app.store.get().profile?.skillPoints || 0,
            'skills.aura': () => game().app.store.get().profile?.auraId || '',
            // 技能分支：每个有分支的技能应带 original + 至少一条 B 路线；档案/检查点快照可回读。
            'skills.branch.count': () => {
                const p = game().app.store.get().profile;
                if (!p) return 0;
                return getClass(p.classId).skills.reduce((sum, s) => sum + (Array.isArray(s.branches) ? s.branches.length : 0), 0);
            },
            'skills.branch.active': () => {
                const p = game().app.store.get().profile;
                if (!p) return {};
                return Object.assign({}, p.skillBranches || {});
            },
            'skills.branch.lockedInRun': () => {
                const g = game();
                const run = g.app.store.get().run;
                return run && g.world.area === 'dungeon' ? 'locked' : 'camp';
            },
            // 祝福池职业过滤：当前职业候选必须落在 通用 ∪ 本职业池内。
            'blessing.pool.eligible': () => {
                const p = game().app.store.get().profile;
                if (!p) return { ok: false, reason: 'no_profile' };
                const ineligible = BLESSINGS.filter((def) => !blessingEligibleForClass(def, p.classId)).map((d) => d.id);
                return { ok: ineligible.length === 0, classId: p.classId, ineligible };
            },
            'skills.bolt.hit': () => {
                const m = game().app.store.get().run?.monsters[3];
                return m && m.hp < m.maxHp ? 'yes' : 'no';
            },
            'skills.fire.near': () => {
                const m = game().app.store.get().run?.monsters[0];
                return m && m.hp < m.maxHp ? 'yes' : 'no';
            },
            'skills.fire.far': () => {
                const m = game().app.store.get().run?.monsters[1];
                return m && m.hp < m.maxHp ? 'yes' : 'no';
            },
            'skills.fire.wall': () => {
                const m = game().app.store.get().run?.monsters[2];
                return m && m.hp < m.maxHp ? 'yes' : 'no';
            },
            'skills.fire.health': () => Math.round(game().app.store.get().run?.monsters[0]?.hp || 0),
            'skills.shield.duration': () => game().app.store.get().run?.player.buffs.find((b) => b.id === 'holy_shield')?.duration || 0,
            'skills.shield.active': () => {
                const g = game();
                return g.app.store.get().run?.player.buffs.some((b) => b.id === 'holy_shield' && b.until > g.world.time) ? 'yes' : 'no';
            },
            'skills.upgrades.layout': () => {
                const buttons = Array.from(document.querySelectorAll('.de-skill-upgrade:not([hidden])'));
                let visible = 0, blocked = 0, clipped = 0;
                for (const btn of buttons) {
                    const r = btn.getBoundingClientRect();
                    if (!r.width || !r.height || getComputedStyle(btn).visibility === 'hidden') continue;
                    visible++;
                    if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) clipped++;
                    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
                    if (!hit || !btn.contains(hit)) blocked++;
                }
                return { visible, blocked, clipped };
            },
            'app.ready': () => ({
                ready: window.__DARK_ECHO_READY__ === true
                    && loadingSnapshot().ready === true
                    && !loadingSnapshot().blocking
                    && !!document.querySelector('#de-root')
                    && !!window.__DARK_ECHO__?.app,
                title: document.title,
                screen: window.__DARK_ECHO__?.world?.snapshot?.().screen || '',
            }),
            'loading.summary': () => loadingSnapshot(),
            'loading.ready': () => loadingSnapshot().ready && !loadingSnapshot().active ? 'yes' : 'no',
            'loading.settled': () => {
                const s = loadingSnapshot();
                return s.total > 0 && s.done === s.total ? 'yes' : 'no';
            },
            'loading.blocking': () => loadingSnapshot().blocking ? 'yes' : 'no',
            'loading.runframe': () => {
                const g = game();
                const run = g.app.store.get().run;
                return run && g.app.renderer.frameReadyResult(run) ? 'yes' : 'no';
            },
            'game.snapshot': () => game().world.snapshot(),
            // 掉落孔位规则：蓝色/稀有自然掉落最多 1 孔，多于 1 孔必须来自工匠词条。
            'sockets.drop_rules': () => {
                const rng = createRng(makeSeed());
                let magic = 0;
                let naturalMulti = 0;
                let artisan = 0;
                let rareMulti = 0;
                let capViolation = 0;
                for (let i = 0; i < 400; i++) {
                    const rarity = i % 2 === 0 ? 'magic' : 'rare';
                    const item = createEquipment(rng, 30, rarity);
                    const sockets = item.sockets ? item.sockets.length : 0;
                    if (item.rarity === 'magic') magic++;
                    if (item.socketAffix) artisan++;
                    if (sockets > 1 && !item.socketAffix) {
                        naturalMulti++;
                        if (item.rarity === 'rare') rareMulti++;
                    }
                    if (sockets > (BASE_BY_KEY[item.baseKey]?.sockets || 0)) capViolation++;
                }
                const legacy = sanitizeItem({
                    id: 'legacy_socket_item',
                    kind: 'armor',
                    baseKey: 'armor2',
                    baseName: '板甲',
                    name: '旧档板甲',
                    rarity: 'magic',
                    ilvl: 30,
                    sockets: [null, null, null, null],
                    maxSockets: 4,
                });
                return {
                    magic,
                    naturalMulti,
                    artisan,
                    rareMulti,
                    capViolation,
                    legacySockets: legacy ? legacy.sockets.length : -1,
                };
            },
            'rarity.colors': () => ({
                unique: RARITIES.unique.color,
                rare: RARITIES.rare.color,
                set: RARITIES.set.color,
                magic: RARITIES.magic.color,
                uniqueDistinct: RARITIES.unique.color !== RARITIES.rare.color
                    && RARITIES.unique.color !== RARITIES.set.color
                    && RARITIES.unique.color !== RARITIES.magic.color ? 1 : 0,
            }),
            // 耐久/修理：读取真实已装备护甲的当前耐久、损坏状态与派生防御。
            'equipment.durability': () => {
                const p = game().app.store.get().profile;
                const item = p?.equipment?.armor || null;
                const status = item ? durabilityStatus(item) : null;
                const stats = p ? deriveStats(p, { buffs: [] }) : null;
                return {
                    equipped: item ? 1 : 0,
                    current: status ? status.current : 0,
                    max: status ? status.max : 0,
                    broken: status && status.broken ? 1 : 0,
                    full: status && status.current >= status.max ? 1 : 0,
                    gold: p?.gold || 0,
                    defense: Math.round(stats?.defense || 0),
                };
            },
            'dungeon.landscape': () => {
                const g = game();
                const run = g.app.store.get().run;
                const impl = g.app.renderer?.impl;
                const pack = run?.map?.landscapePack;
                return {
                    pack: pack?.key || '',
                    ground: pack?.groundTextures?.map((item) => item.key).join(',') || '',
                    grassTiles: pack?.grassTilePaths?.length || 0,
                    water: pack?.waterTextures?.map((item) => item.key).join(',') || '',
                    edge: pack?.edgeTextures?.map((item) => item.key).join(',') || '',
                    decor: pack?.decorModels?.map((item) => item.key).join(',') || '',
                    blocked: pack?.blockedRenderer?.kind || '',
                    landCount: impl?.naturalLandTiles?.length || 0,
                    waterCount: impl?.naturalWaterTiles?.length || 0,
                    shoreCount: impl?.naturalShoreTiles?.length || 0,
                    decorCount: impl?.naturalDecor?.length || 0,
                    hasNaturalSurface: !!impl?.naturalLandscape?.group,
                };
            },
            'movement.facing': () => {
                const dir = game().app.store.get().run?.player.facing;
                return dir ? `${Math.round(dir.x * 100) / 100},${Math.round(dir.y * 100) / 100}` : '';
            },
            'movement.renderaligned': () => {
                const g = game();
                const dir = g.app.store.get().run?.player.facing;
                const hero = g.app.renderer?.impl?.hero;
                return dir && hero && Math.sin(hero.rotation.y) * dir.x + Math.cos(hero.rotation.y) * dir.y > 0.99 ? 'yes' : 'no';
            },
            'wolves.count': () => String(game().app.store.get().run?.allies.filter((a) => a.type === 'wolf').length || 0),
            'wolves.model.ready': () => {
                const g = game();
                const wolves = g.app.store.get().run?.allies.filter((a) => a.type === 'wolf') || [];
                return wolves.length > 0 && wolves.every((a) => !!g.app.renderer?.impl?.allies.get(a.id)?.modelInstance) ? 'yes' : 'no';
            },
            'wolves.model.clips': () => {
                const instance = Array.from(game().app.renderer?.impl?.allies.values() || []).find((e) => e.modelInstance)?.modelInstance;
                return instance?.controller.getClipNames().join(',') || '';
            },
            'wolves.model.moving': () => {
                const entries = Array.from(game().app.renderer?.impl?.allies.values() || []);
                return entries.some((e) => e.modelInstance?.actions.get('walk')?.isRunning()
                    && e.modelInstance.actions.get('walk').time > 0) ? 'yes' : 'no';
            },
            'wolves.model.attacked': () => {
                const g = game();
                const wolves = g.app.store.get().run?.allies.filter((a) => a.type === 'wolf') || [];
                return wolves.some((a) => a.attackSeq > 0 && g.app.renderer?.impl?.allies.get(a.id)?.modelInstance?.actions.get('attack')?.time > 0) ? 'yes' : 'no';
            },
            'wolves.model.pose': () => {
                const entries = Array.from(game().app.renderer?.impl?.allies.values() || []).filter((e) => e.modelInstance);
                if (!entries.length) return { count: 0 };
                const instance = entries[0].modelInstance;
                instance.root.updateWorldMatrix(true, true);
                const bounds = new Box3().setFromObject(instance.root, true);
                const size = bounds.getSize(new Vector3());
                const skins = [];
                instance.model.traverse((node) => { if (node.isSkinnedMesh) skins.push(node); });
                let secondSkeleton = null;
                entries[1]?.modelInstance.model.traverse((node) => { if (node.isSkinnedMesh) secondSkeleton = node.skeleton; });
                return { count: entries.length, minY: bounds.min.y, maxY: bounds.max.y,
                    width: size.x, height: size.y, length: size.z,
                    referenceLength: instance.dimensions.z, scale: instance.scale,
                    skins: skins.length, joints: skins[0]?.skeleton.bones.length || 0,
                    independentSkeletons: entries.length < 2 || skins[0]?.skeleton !== secondSkeleton,
                    mixerTime: instance.mixer.time, attackTime: instance.actions.get('attack')?.time || 0,
                    gaitTime: instance.actions.get('walk')?.time || 0 };
            },
            'wolves.separated': () => {
                const wolves = game().app.store.get().run?.allies.filter((a) => a.type === 'wolf') || [];
                return wolves.length >= 2 && wolves.every((a, i) => wolves.every((b, j) => i === j
                    || Math.hypot(a.x - b.x, a.y - b.y) >= 45)) ? 'yes' : 'no';
            },
            'wolves.renderaligned': () => {
                const g = game();
                const r = g.app.store.get().run;
                const wolves = r?.allies.filter((a) => a.type === 'wolf') || [];
                return wolves.length >= 2 && wolves.every((a) => {
                    const group = g.app.renderer?.impl?.allies.get(a.id)?.group;
                    return group && a.facingDir
                        && Math.sin(group.rotation.y) * a.facingDir.x + Math.cos(group.rotation.y) * a.facingDir.y > 0.99;
                }) ? 'yes' : 'no';
            },
            'wolves.summary': () => {
                const g = game();
                const r = g.app.store.get().run;
                const wolves = r?.allies.filter((a) => a.type === 'wolf') || [];
                let minDistance = Infinity;
                wolves.forEach((a, i) => wolves.slice(i + 1).forEach((b) => {
                    minDistance = Math.min(minDistance, Math.hypot(a.x - b.x, a.y - b.y));
                }));
                return { count: wolves.length, minDistance: Number.isFinite(minDistance) ? minDistance : 0,
                    moving: wolves.filter((a) => a.moving).length,
                    walkable: wolves.every((a) => isWalkable(r.map, a.x, a.y, a.radius)),
                    rendered: wolves.filter((a) => g.app.renderer?.impl?.allies.has(a.id)).length,
                    playerX: r?.player.x || 0, playerY: r?.player.y || 0,
                    firstX: wolves[0]?.x || 0, firstY: wolves[0]?.y || 0,
                    secondX: wolves[1]?.x || 0, secondY: wolves[1]?.y || 0 };
            },
            'tutorial.step': () => game().app.store.get().profile?.tutorial?.step || 'none',
            'tutorial.samplelife': () => {
                const w = game().app.store.get();
                const p = w.profile;
                const slot = p && Object.keys(p.equipment).find((key) => p.equipment[key]?.id === p.tutorial?.ids.sample);
                if (!slot || !w.run) return '0';
                const equipment = { ...p.equipment, [slot]: null };
                return String(w.run.stats.maxLife - deriveStats({ ...p, equipment }).maxLife);
            },
            'tutorial.summary': () => {
                const g = game();
                const p = g.app.store.get().profile;
                const t = p?.tutorial;
                const base = t && g.world.tutorial.find(t.ids.base);
                return { step: t?.step || 'none', phase: t?.phase || '',
                    basicsDone: t?.basicsDone === true, craftDone: t?.craftDone === true,
                    basicsSteps: TUTORIAL_BASICS_STEPS.length, craftSteps: TUTORIAL_CRAFT_STEPS.length,
                    active: t?.active === true, earned: t?.earned === true,
                    crafted: t?.crafted === true, slots: base?.sockets?.filter(Boolean).length || 0,
                    runeword: base?.runeword?.key || '',
                    sampleEquipped: !!t && Object.values(p.equipment).some((i) => i?.id === t.ids.sample),
                    ruby1: stackCount(p, 'gem:ruby:1'),
                    rewardsOnGround: g.app.store.get().run?.groundItems.filter((i) => t && Object.values(t.ids).includes(i.item.id)).length || 0 };
            },
            'combat.count': () => String(game().app.store.get().run?.basicAttackCount || 0),
            'combat.source': () => game().app.store.get().run?.lastBasicAttack?.source || 'none',
            'combat.nearest': () => {
                const r = game().app.store.get().run;
                return r?.lastBasicAttack?.targetId && r.lastBasicAttack.targetId === r.combatFixture?.nearId ? 'yes' : 'no';
            },
            'combat.summary': () => {
                const g = game();
                const r = g.app.store.get().run;
                const m = r?.monsters.find((enemy) => enemy.id === r.combatFixture?.nearId);
                const last = r?.lastBasicAttack;
                return {
                    count: r?.basicAttackCount || 0, source: last?.source || 'none',
                    dx: last?.dx || 0, dy: last?.dy || 0,
                    nearHp: m?.hp || 0, nearMaxHp: m?.maxHp || 0,
                    nearOnScreen: !!m && !!g.world.isPointOnScreen?.(r, m.x, m.y),
                    nearLos: !!m && hasLineOfSight(r.map, r.player.x, r.player.y, m.x, m.y),
                    x: r?.player.x || 0, y: r?.player.y || 0,
                    floating: r?.floating.length || 0,
                };
            },
            'combat.float': () => {
                const f = game().app.store.get().run?.floating[0];
                return { id: f?.id || '', text: f?.text || '', x: f?.x || 0, y: f?.y || 0,
                    ttl: f?.ttl || 0, maxTtl: f?.maxTtl || 0, rise: f?.rise || 0,
                    alpha: f ? Math.min(1, f.ttl / 400) : 0 };
            },
            'game.menu': () => {
                const w = game().app.store.get();
                return {
                    saveExists: !!w.meta.saveExists,
                    classes: ['sorceress', 'paladin', 'berserker', 'druid'],
                    savedLevel: w.meta.savedProfile?.level || 0,
                    activeSlot: w.meta.activeSlot,
                    maxSlots: w.meta.maxSlots,
                    baseSlots: w.meta.baseSlots,
                    characterSlotBonus: w.meta.characterSlotBonus,
                    slots: (w.meta.slots || []).map((slot) => ({
                        slot: slot.slot,
                        unlocked: !!slot.unlocked,
                        empty: !!slot.empty,
                        classId: slot.classId || '',
                        level: slot.level || 0,
                    })),
                };
            },
            'game.slots': () => {
                const w = game().app.store.get();
                return {
                    activeSlot: w.meta.activeSlot,
                    maxSlots: w.meta.maxSlots,
                    baseSlots: w.meta.baseSlots,
                    characterSlotBonus: w.meta.characterSlotBonus,
                    occupied: (w.meta.slots || []).filter((slot) => !slot.empty).length,
                    unlocked: (w.meta.slots || []).filter((slot) => slot.unlocked).length,
                };
            },
            'menu.slots.count': () => String(document.querySelectorAll('#de-slot-grid .de-slot-card').length),
            'stash.cells.count': () => String(document.querySelectorAll('.de-stash-grid .de-inv-cell').length),
            'stash.cells.square': () => {
                const cells = Array.from(document.querySelectorAll('.de-stash-grid .de-inv-cell'));
                if (!cells.length) return 'no-grid';
                const square = cells.every((cell) => {
                    const rect = cell.getBoundingClientRect();
                    return rect.width > 0 && rect.height > 0
                        && Math.abs(rect.width - rect.height) <= 1.5;
                });
                return square ? 'yes' : 'no';
            },
            'stash.cells.fit': () => {
                const panel = document.querySelector('[data-ui-id="panel.camp"]');
                const wrap = document.querySelector('[data-ui-id="stash.scroll"]');
                if (!panel || !wrap) return 'no-grid';
                const bounds = panel.getBoundingClientRect();
                const rect = wrap.getBoundingClientRect();
                return rect.top >= bounds.top - 1 && rect.bottom <= bounds.bottom - 1 ? 'yes' : 'no';
            },
            'stash.openBag.fit': () => {
                const panel = document.querySelector('[data-ui-id="panel.camp"]');
                const button = document.querySelector('[data-ui-id="stash.scroll"] + .de-panel__row button');
                if (!panel || !button) return 'no';
                const bounds = panel.getBoundingClientRect();
                const rect = button.getBoundingClientRect();
                return rect.top >= bounds.top - 1 && rect.bottom <= bounds.bottom - 1 ? 'yes' : 'no';
            },
            'inventory.cells.size': () => {
                const cells = Array.from(document.querySelectorAll('.de-inv-grid .de-inv-cell'));
                if (!cells.length) return 'no-grid';
                const min = Math.min(...cells.flatMap((cell) => {
                    const rect = cell.getBoundingClientRect();
                    return [rect.width, rect.height];
                }));
                return min >= 40 ? 'yes' : `too-small:${Math.round(min)}`;
            },
            'inventory.grid.scrollable': () => {
                const wrap = document.querySelector('[data-ui-id="inventory.scroll"]');
                if (!wrap) return 'no-scroll';
                return wrap.scrollHeight > wrap.clientHeight + 1 || wrap.scrollWidth > wrap.clientWidth + 1 ? 'yes' : 'no';
            },
            'stash.cells.size': () => {
                const cells = Array.from(document.querySelectorAll('.de-stash-grid .de-inv-cell'));
                if (!cells.length) return 'no-grid';
                const min = Math.min(...cells.flatMap((cell) => {
                    const rect = cell.getBoundingClientRect();
                    return [rect.width, rect.height];
                }));
                return min >= 40 ? 'yes' : `too-small:${Math.round(min)}`;
            },
            'stash.grid.scrollable': () => {
                const wrap = document.querySelector('[data-ui-id="stash.scroll"]');
                if (!wrap) return 'no-scroll';
                return wrap.scrollHeight > wrap.clientHeight + 1 || wrap.scrollWidth > wrap.clientWidth + 1 ? 'yes' : 'no';
            },
            'ember.buttons.bordered': () => {
                const store = document.querySelector('.de-ember-store');
                if (!store) return 'no-store';
                const buttons = Array.from(store.querySelectorAll('.de-btn'));
                if (!buttons.length) return 'no-buttons';
                const bordered = buttons.every((button) => {
                    const style = getComputedStyle(button);
                    return style.borderTopStyle !== 'none' && parseFloat(style.borderTopWidth) >= 1;
                });
                return bordered ? 'yes' : 'no';
            },
            'ui.art.applied': () => {
                const root = document.querySelector('#app');
                if (!root) return 'no-root';
                const style = getComputedStyle(root);
                const keys = ['--ui-section-header', '--ui-currency-badge', '--ui-frame-sheet', '--ui-rune-icon'];
                const missing = keys.filter((key) => !style.getPropertyValue(key).includes('url('));
                return missing.length ? `missing:${missing.join(',')}` : 'yes';
            },
            'equip.slots.count': () => String(document.querySelectorAll('.de-equip-slot').length),
            'equip.slots.square': () => {
                const slots = Array.from(document.querySelectorAll('.de-equip-slot'));
                if (!slots.length) return 'no-slots';
                const square = slots.every((slot) => {
                    const rect = slot.getBoundingClientRect();
                    return rect.width > 0 && rect.height > 0
                        && Math.abs(rect.width - rect.height) <= 1.5;
                });
                return square ? 'yes' : 'no';
            },
            'equip.icons.square': () => {
                const icons = Array.from(document.querySelectorAll('.de-equip-slot .de-item-art--equip'));
                if (!icons.length) return 'no-icon';
                const square = icons.every((icon) => {
                    const rect = icon.getBoundingClientRect();
                    return rect.width > 0 && rect.height > 0
                        && Math.abs(rect.width - rect.height) <= 1.5;
                });
                return square ? 'yes' : 'no';
            },
            'ui.movePad.large': () => {
                const pad = document.querySelector('#de-move-pad');
                const stick = document.querySelector('#de-move-zone');
                if (!pad || !stick) return 'no';
                const padRect = pad.getBoundingClientRect();
                const stickRect = stick.getBoundingClientRect();
                return padRect.width >= stickRect.width * 1.8
                    && padRect.height >= stickRect.height * 1.5
                    && padRect.right > stickRect.right + 40
                    && padRect.top < stickRect.top ? 'yes' : 'no';
            },
            'ui.movePad.moved': () => window.__PM_MOVE_PAD_TEST__?.ok ? 'yes' : 'no',
            'ui.mobile.bars': () => {
                const bars = document.querySelector('.de-mobile-bars');
                const xp = document.querySelector('.de-xpbar');
                if (!bars || !xp) return 'no';
                const barRect = bars.getBoundingClientRect();
                const xpRect = xp.getBoundingClientRect();
                const centered = Math.abs((barRect.left + barRect.right) / 2 - window.innerWidth / 2) <= 4;
                return centered && barRect.bottom < xpRect.top - 2 ? 'yes' : 'no';
            },
            'ui.mobile.potions': () => {
                const potions = document.querySelector('.de-mobile-potions');
                if (!potions) return 'no';
                const rect = potions.getBoundingClientRect();
                if (rect.left < window.innerWidth * 0.55 || rect.right > window.innerWidth + 1) return 'no';
                const bars = document.querySelector('.de-mobile-bars');
                if (bars && rectsOverlap(rect, bars.getBoundingClientRect())) return 'no';
                const skills = Array.from(document.querySelectorAll('.de-mobile-skill'));
                if (skills.some((skill) => rectsOverlap(rect, skill.getBoundingClientRect()))) return 'no';
                const pickup = document.querySelector('#de-pickup-btn');
                if (pickup && pickup.classList.contains('is-visible')
                    && rectsOverlap(rect, pickup.getBoundingClientRect())) return 'no';
                return 'yes';
            },
            'ui.mobile.pickup': () => {
                const pickup = document.querySelector('#de-pickup-btn');
                if (!pickup || !pickup.classList.contains('is-visible')) return 'hidden';
                const rect = pickup.getBoundingClientRect();
                return rect.left > window.innerWidth * 0.55 && rect.right <= window.innerWidth + 1 ? 'yes' : 'no';
            },
            'radar.ready': () => {
                const canvas = document.querySelector('[data-ui-id="hud.radar"] canvas');
                return canvas && canvas.width > 0 && canvas.height > 0 ? 'yes' : 'no';
            },
            'radar.painted': () => {
                const canvas = document.querySelector('[data-ui-id="hud.radar"] canvas');
                if (!canvas) return 'no-canvas';
                try {
                    const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
                    for (let i = 3; i < data.length; i += 4) {
                        if (data[i] > 0) return 'yes';
                    }
                    return 'no';
                } catch {
                    return 'no';
                }
            },
            'radar.layout.ok': () => {
                const radar = document.querySelector('[data-ui-id="hud.radar"]');
                const buttons = document.querySelector('.de-hud__buttons');
                if (!radar || !buttons) return 'no';
                const rect = radar.getBoundingClientRect();
                const buttonRect = buttons.getBoundingClientRect();
                return rect.width > 60 && rect.height > 60
                    && rect.top >= buttonRect.bottom - 1
                    && rect.right <= window.innerWidth + 1 ? 'yes' : 'no';
            },
            'radar.boss.mode': () => radarBossMode(game().app.store.get().run),
            'radar.boss.mode.valid': () => {
                const mode = radarBossMode(game().app.store.get().run);
                return mode === 'inside' || mode === 'edge' ? 'yes' : mode;
            },
            'radar.projection.ok': () => {
                const inside = projectRadar({ x: 0, y: 0 }, { x: 100, y: 0 }, RADAR_RANGE, 40);
                const edge = projectRadar({ x: 0, y: 0 }, { x: RADAR_RANGE * 10, y: 0 }, RADAR_RANGE, 40);
                const ok = inside.inside && !edge.inside
                    && Math.abs(inside.x - 40 * 100 / RADAR_RANGE) < 0.01
                    && Math.abs(edge.x - 40) < 0.01
                    && Math.abs(edge.y) < 0.01;
                return ok ? 'yes' : 'no';
            },
            'menu.slots.fit': () => {
                const grid = document.querySelector('#de-slot-grid');
                const cards = grid ? Array.from(grid.querySelectorAll('.de-slot-card')) : [];
                if (cards.length !== 6) return 'no';
                const rects = cards.map((card) => card.getBoundingClientRect());
                const inside = rects.every((rect) => rect.width > 20
                    && rect.left >= -1 && rect.right <= window.innerWidth + 1);
                const ordered = rects.every((rect, index) => index === 0
                    || rect.left >= rects[index - 1].right - 1);
                return inside && ordered ? 'yes' : 'no';
            },
            'game.inventory': () => {
                const w = game().app.store.get();
                const p = w.profile;
                if (!p) return { inventory: [], equipment: {}, gold: 0, skillPoints: 0 };
                return {
                    inventory: p.inventory.map((i) => ({ id: i.id, name: i.name, rarity: i.rarity, kind: i.kind })),
                    equipment: Object.fromEntries(Object.keys(p.equipment).map((k) => [k, p.equipment[k]?.name || null])),
                    gold: p.gold,
                    skillPoints: p.skillPoints,
                };
            },
            'socketlab.filled': () => {
                const p = game().app.store.get().profile;
                const first = p?.equipment?.boots?.sockets?.[0];
                return first && first.kind === 'rune' ? 'yes' : 'no';
            },
            'socketlab.stash_empty': () => {
                const p = game().app.store.get().profile;
                if (!p) return 'no-profile';
                return p.stash.some((i) => i.kind === 'rune') ? 'no' : 'yes';
            },
            'game.run': () => {
                const w = game().app.store.get();
                const r = w.run;
                if (!r) return null;
                return {
                    depth: r.depth,
                    seed: r.seed,
                    monsters: r.monsters.filter((m) => !m.dead).length,
                    groundItems: r.groundItems.length,
                    exitActive: r.exitActive,
                    bossHp: r.boss && !r.boss.dead ? Math.round(r.boss.hp) : 0,
                    player: { x: r.player.x, y: r.player.y, hp: r.player.hp, mana: r.player.mana },
                    kills: r.kills,
                };
            },
            'render.3d.mode': () => {
                const r = game().app.renderer;
                return r?.impl ? 'three' : (r?.fallback ? 'canvas2d' : 'none');
            },
            'render.3d.webgl': () => {
                const r = game().app.renderer;
                const canvas = r?.canvas;
                if (!canvas || typeof canvas.getContext !== 'function') return 'no';
                try {
                    return (canvas.getContext('webgl2') || canvas.getContext('webgl')) ? 'yes' : 'no';
                } catch {
                    return 'no';
                }
            },
            'render.3d.overlay': () => (game().app.renderer?.overlay ? 'yes' : 'no'),
            'render.3d.instances': () => {
                const impl = game().app.renderer?.impl;
                if (!impl) return '0';
                return String((impl.floorMesh?.count || 0) + (impl.wallMesh?.count || 0));
            },
            'render.3d.camera': () => {
                const cam = game().app.renderer?.impl?.camera;
                if (!cam) return 'none';
                return `${cam.position.x.toFixed(1)},${cam.position.y.toFixed(1)},${cam.position.z.toFixed(1)}`;
            },
            'render.3d.actors': () => {
                const impl = game().app.renderer?.impl;
                if (!impl) return 'none';
                return `${impl.monsters.size}/${impl.projectiles.size}/${impl.items.size}`;
            },
            'render.3d.hero.mode': () => {
                const parts = game().app.renderer?.impl?.heroParts;
                if (!parts) return 'none';
                return parts.modelController ? 'glb' : 'fallback';
            },
            'render.3d.hero.clips': () => {
                const controller = game().app.renderer?.impl?.heroParts?.modelController;
                return controller ? controller.getClipNames().join(',') : '';
            },
            'render.3d.hero.state': () => {
                const controller = game().app.renderer?.impl?.heroParts?.modelController;
                if (!controller) return 'none';
                const state = controller.getDebugState();
                return `${state.locomotion}/${state.oneShot || 'none'}`;
            },
            'render.3d.hero.class': () => game().app.store.get().profile?.classId || '',
            'game.lastprojectile': () => {
                const list = playerProjectiles();
                const p = list.length ? list[list.length - 1] : null;
                return {
                    active: !!p,
                    vx: p ? Math.round(p.vx) : 0,
                    vy: p ? Math.round(p.vy) : 0,
                    upward: p ? p.vy < -120 : false,
                    rightward: p ? p.vx > 80 : false,
                    owner: p?.owner || '',
                    source: p?.sourceSkill || '',
                };
            },
            'game.skillaim': () => {
                const aim = window.__DARK_ECHO__?.input?.getSkillAim?.() || null;
                return {
                    active: aim?.active === true,
                    index: aim?.index ?? -1,
                    dx: Math.round((aim?.dir?.x || 0) * 100) / 100,
                    dy: Math.round((aim?.dir?.y || 0) * 100) / 100,
                    power: Math.round((aim?.power || 0) * 100) / 100,
                };
            },
            'game.lastprojectile.active': () => (playerProjectiles().length > 0 ? 'yes' : 'no'),
            'game.lastprojectile.source': () => {
                const list = playerProjectiles();
                return list.length ? (list[list.length - 1].sourceSkill || '') : '';
            },
            'game.lastprojectile.upward': () => {
                const list = playerProjectiles();
                return list.length && list[list.length - 1].vy < -120 ? 'yes' : 'no';
            },
            'game.lastprojectile.rightward': () => {
                const list = playerProjectiles();
                return list.length && list[list.length - 1].vx > 80 ? 'yes' : 'no';
            },
            'game.movedup': () => {
                const run = game().world.world.run;
                if (!run || !Number.isFinite(run.startPlayerY)) return 'no';
                return run.player.y < run.startPlayerY - 4 ? 'yes' : 'no';
            },
            'game.moved': () => {
                const run = game().world.world.run;
                if (!run) return 'no';
                const dx = Math.abs(run.player.x - (run.startPlayerX ?? run.player.x));
                const dy = Math.abs(run.player.y - (run.startPlayerY ?? run.player.y));
                return dx > 4 || dy > 4 ? 'yes' : 'no';
            },
            'game.canpickup': () => (game().app.store.get().view.canPickup ? 'yes' : 'no'),
            'game.reveal': () => {
                const w = game().app.store.get();
                const run = w.run;
                const helm = w.profile?.equipment?.helm || null;
                const helmBonus = helm
                    ? ((helm.mods || []).find((m) => m.stat === 'revealBonus')?.value || 0)
                    : 0;
                return {
                    active: !!run,
                    classId: w.profile?.classId || '',
                    revealRadius: run?.stats?.revealRadius || 0,
                    helm: helm?.name || '',
                    helmBonus,
                };
            },
            'game.reveal.radius': () => {
                const run = game().app.store.get().run;
                return String(run?.stats?.revealRadius || 0);
            },
            'game.reveal.class': () => game().app.store.get().profile?.classId || '',
            'game.reveal.helm_bonus': () => {
                const helm = game().app.store.get().profile?.equipment?.helm || null;
                return String(helm ? ((helm.mods || []).find((m) => m.stat === 'revealBonus')?.value || 0) : 0);
            },
            'game.reveal.bonus_range': () => {
                const helm = game().app.store.get().profile?.equipment?.helm || null;
                if (!helm) return 'no-helm';
                const bonus = (helm.mods || []).find((m) => m.stat === 'revealBonus')?.value || 0;
                return bonus >= 1 && bonus <= 2 ? 'yes' : 'no';
            },
            'game.reveal.boosted': () => {
                const w = game().app.store.get();
                const run = w.run;
                if (!run || !w.profile) return 'no-run';
                const helm = w.profile.equipment.helm || null;
                const bonus = helm ? ((helm.mods || []).find((m) => m.stat === 'revealBonus')?.value || 0) : 0;
                const bases = { berserker: 8.5, druid: 9.5, sorceress: 10.5, paladin: 11.5 };
                const expected = (bases[w.profile.classId] || 8.5) + bonus;
                return Math.abs((run.stats.revealRadius || 0) - expected) < 0.001 ? 'yes' : 'no';
            },
            'game.helmetlight.rates_ok': () => {
                const lab = game().world.debugHelmetLightLab(200);
                const keys = ['magic', 'rare', 'set', 'unique'];
                const ok = keys.every((key) => {
                    const b = lab.buckets[key];
                    return !!b && b.rate >= 0.12 && b.rate <= 0.28
                        && b.min >= 1 && b.max <= 2 && b.invalid === 0;
                });
                return ok ? 'yes' : 'no';
            },
            'game.helmetlight.max_bonus_lte2': () => {
                const lab = game().world.debugHelmetLightLab(200);
                return lab.bluePlus.maxBonus <= 2 ? 'yes' : 'no';
            },
            'game.helmetlight.normal_superior_zero': () => {
                const lab = game().world.debugHelmetLightLab(200);
                return lab.normalSuperiorWithLight === 0 ? 'yes' : 'no';
            },
            'game.helmetlight.all_helmets': () => {
                const lab = game().world.debugHelmetLightLab(200);
                return lab.bluePlus.invalid === 0 ? 'yes' : 'no';
            },
            'ui.equip_error': () => ((document.querySelector('#de-toast-stack')?.textContent || '').includes('物品不在背包中') ? 'yes' : 'no'),
            'game.visibility.radius_used': () => String(game().world.world.run?.map?.lastVisibilityRadius ?? 'none'),
            'game.visibility.lit_count': () => String(game().world.world.run?.map?.lastLitCount ?? -1),
            'game.lit.ok': () => {
                const map = game().world.world.run?.map;
                if (!map || !map.lit) return 'missing';
                let count = 0;
                for (let i = 0; i < map.lit.length; i++) {
                    if (map.lit[i] === 1) count++;
                }
                return count >= 200 ? 'yes' : 'no';
            },
            'paid.ready': () => (game().app.store.get().ui.paid?.ready ? 'yes' : 'no'),
            'paid.starting': () => (game().app.store.get().ui.paid?.starting ? 'yes' : 'no'),
            'paid.ember': () => String(walletAmount(game().app.store.get().ui.paid?.wallet, 'currency', 'ember')),
            'paid.catalog.count': () => String((game().app.store.get().ui.paid?.catalog || []).length),
            'paid.error': () => game().app.store.get().ui.paid?.error || '',
            'paid.busy': () => (game().app.store.get().ui.paid?.busy ? 'yes' : 'no'),
            'paid.pending': () => (game().app.store.get().ui.paid?.pendingOrder ? 'yes' : 'no'),
            'paid.stash_owned': () => (walletEntitlement(game().app.store.get().ui.paid?.wallet, 'stash_plus').owned ? 'yes' : 'no'),
            'paid.blessing_owned': () => (walletEntitlement(game().app.store.get().ui.paid?.wallet, 'ember_blessing').owned ? 'yes' : 'no'),
            'paid.last.status': () => game().app.store.get().ui.paid?.last?.status || 'none',
            'paid.last.message': () => game().app.store.get().ui.paid?.last?.message || '',
            'paid.stash_capacity': () => String(stashCapacity(game().app.store.get().profile)),
            'paid.last_service': () => game().app.store.get().ui.paid?.lastService?.code || '',
            'paid.last_service_item': () => game().app.store.get().ui.paid?.lastService?.item || '',
            'paid.last_service_detail': () => game().app.store.get().ui.paid?.lastService?.detail || '',
            'paid.last_service_rarity': () => game().app.store.get().ui.paid?.lastService?.rarity || '',
            'paid.last_service_number': () => String(game().app.store.get().ui.paid?.lastService?.number || 0),
            'paid.last_service_high_ok': () => {
                const s = game().app.store.get().ui.paid?.lastService;
                return s?.code === 'rune_random_high' && s.number >= 15 && s.number <= 25 ? 'yes' : 'no';
            },
            'paid.last_service_socket_ok': () => {
                const s = game().app.store.get().ui.paid?.lastService;
                return s?.kind === 'socket' && s.count >= 1 && s.count <= s.max ? 'yes' : 'no';
            },
            'paid.last_service_socket_max_ok': () => {
                const s = game().app.store.get().ui.paid?.lastService;
                return s?.code === 'socket_max' && s.count === s.max && s.max > 0 ? 'yes' : 'no';
            },
            'paid.last_service_craft_ok': () => {
                const s = game().app.store.get().ui.paid?.lastService;
                return s?.kind === 'craft' && !!s.item
                    && (s.rarity === 'magic' || s.rarity === 'rare') ? 'yes' : 'no';
            },
            'ads.ready': () => (game().app.store.get().ui.ads?.ready ? 'yes' : 'no'),
            'ads.count': () => String(game().app.store.get().ui.ads?.count || 0),
            'ads.limit': () => String(game().app.store.get().ui.ads?.limit || 0),
            'ads.busy': () => (game().app.store.get().ui.ads?.busy ? 'yes' : 'no'),
            'ads.mock': () => (game().app.store.get().ui.ads?.mock ? 'yes' : 'no'),
            'ads.last.status': () => game().app.store.get().ui.ads?.last?.status || 'none',
            'ads.last.message': () => game().app.store.get().ui.ads?.last?.message || '',
            'game.magic_find': () => String(Math.round(game().app.store.get().run?.stats?.magicFind || 0)),
            'ui.panel_covers_hud': () => {
                const layer = document.querySelector('#de-panel-layer');
                const bars = [
                    document.querySelector('[data-ui-id="controls.lifeBar"]'),
                    document.querySelector('[data-ui-id="controls.manaBar"]'),
                ].filter(Boolean);
                if (!layer || !layer.classList.contains('is-visible') || bars.length < 2) return 'no-panel';
                return bars.every((bar) => {
                    const r = bar.getBoundingClientRect();
                    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
                    return !!hit && !bar.contains(hit) && layer.contains(hit);
                }) ? 'yes' : 'no';
            },
            'ui.hud.bars_ok': () => {
                const life = document.querySelector('[data-ui-id="controls.lifeBar"]');
                const mana = document.querySelector('[data-ui-id="controls.manaBar"]');
                const stick = document.querySelector('[data-ui-id="controls.moveStick"]');
                if (!life || !mana || !stick) return 'missing';
                const lr = life.getBoundingClientRect();
                const mr = mana.getBoundingClientRect();
                const sr = stick.getBoundingClientRect();
                const visible = (el, rect) => {
                    const cs = getComputedStyle(el);
                    return cs.display !== 'none' && cs.visibility !== 'hidden'
                        && Number(cs.opacity) > 0.3 && rect.width > 80 && rect.height >= 18;
                };
                const gap = mr.top - lr.bottom;
                const aboveStick = mr.bottom <= sr.top;
                return visible(life, lr) && visible(mana, mr) && gap >= 2 && gap <= 10 && aboveStick
                    ? 'yes' : 'no';
            },
            'ui.attack_button_count': () => String(document.querySelectorAll('[data-ui-id="controls.attackBtn"]').length),
            'game.attack_fired': () => {
                const run = game().world.world.run;
                return run && run.player.attackCd > game().world.time ? 'yes' : 'no';
            },
            'game.skillaim.active': () => (window.__DARK_ECHO__?.input?.getSkillAim?.()?.active === true ? 'yes' : 'no'),
            'game.skillaim.upward': () => {
                const aim = window.__DARK_ECHO__?.input?.getSkillAim?.();
                return aim && aim.dir && aim.dir.y < -0.8 ? 'yes' : 'no';
            },
            'game.skillaim.dx': () => {
                const aim = window.__DARK_ECHO__?.input?.getSkillAim?.();
                return String(Math.round((aim?.dir?.x || 0) * 100) / 100);
            },
            'game.skillaim.dy': () => {
                const aim = window.__DARK_ECHO__?.input?.getSkillAim?.();
                return String(Math.round((aim?.dir?.y || 0) * 100) / 100);
            },
            'game.skillaim.power': () => {
                const aim = window.__DARK_ECHO__?.input?.getSkillAim?.();
                return String(Math.round((aim?.power || 0) * 100) / 100);
            },
            'input.skill1key': () => (game().input?.controls?.actions?.skill1 || []).join(','),
            'input.skill2key': () => (game().input?.controls?.actions?.skill2 || []).join(','),
            'input.potion1key': () => (game().input?.controls?.actions?.potion1 || []).join(','),
        },
        fixtures: {
            ...questContract.fixtures,
            ...stackContract.fixtures,
            'skills.paladin': async () => { await waitForGameReady(); return prepareSkills('paladin'); },
            'skills.sorceress': async () => { await waitForGameReady(); return prepareSkills('sorceress'); },
            'skills.berserker': async () => { await waitForGameReady(); return prepareSkills('berserker'); },
            'skills.druid': async () => { await waitForGameReady(); return prepareSkills('druid'); },
            'game.arena': () => game().world.debugArena('sorceress'),
            'game.lab': () => game().world.debugItemLab(),
            'game.pickupnear': () => {
                const g = game();
                if (!g.world.world.run) g.world.debugStart('paladin');
                return g.world.debugPickupNearby();
            },
            'game.paidlab': () => game().world.debugPaidServiceLab(),
            'game.socketlab': () => game().world.debugSocketLab(),
            'game.inventorylab': () => game().world.debugInventoryLab(),
            'game.stashlab': () => game().world.debugStashLab(),
            'game.durabilitylab': () => game().world.debugDurabilityLab(),
        },
        actions: {
            // 背包/品质 UI 自测入口；放在能力清单最前，避免被预览桥截断。
            'game.inventorylab': () => {
                const g = game();
                if (!g.world.world.profile) g.world.debugStart('sorceress');
                return g.world.debugInventoryLab();
            },
            // 雷链回归：准备 10 级法师与固定怪位，学习雷链；放在能力清单最前避免被截断。
            'chain.prepare': async () => {
                await waitForGameReady();
                const result = prepareSkills('sorceress');
                const profile = game().app.store.get().profile;
                game().app.events.emit('game:useSkillPoint', { skillId: 'chain_lightning' });
                game().world.notify();
                await waitLoadingSettled();
                return {
                    ok: true,
                    level: result.level,
                    rank: profile?.skills?.chain_lightning || 0,
                };
            },
            // 雷链回归：通过真实施法入口向东释放第 3 个技能。
            'chain.cast': () => {
                game().world.debugCast(2, 1, 0);
                return { ok: true, now: game().world.time || 0 };
            },
            // 怪物视野/动画回归：远距离开视野时整组隐藏，回到视野后真实移动进入 walk。
            'monsters.visibility': async () => {
                await waitForGameReady();
                prepareSkills('sorceress');
                await waitLoadingSettled();
                const g = game();
                const run = g.app.store.get().run;
                const impl = g.app.renderer?.impl;
                if (!run || !impl) return { ok: 0, reason: 'not_ready' };
                const p = run.player;
                const home = { x: p.x, y: p.y };
                const reveal = run.stats.revealRadius || 8.5;
                p.x = 10 * TILE;
                p.y = 10 * TILE;
                run.camera.x = p.x;
                run.camera.y = p.y;
                markVisibility(run.map, p.x, p.y, reveal);
                g.world.notify();
                await new Promise((resolve) => setTimeout(resolve, 350));
                let farVisible = 0;
                let farHidden = 0;
                let farTotal = 0;
                for (const m of run.monsters) {
                    if (m.dead) continue;
                    const entry = impl.monsters.get(m.id);
                    if (!entry) continue;
                    farTotal++;
                    if (entry.group.visible) farVisible++;
                    else farHidden++;
                }
                p.x = home.x;
                p.y = home.y;
                run.camera.x = p.x;
                run.camera.y = p.y;
                markVisibility(run.map, p.x, p.y, reveal);
                g.world.notify();
                await new Promise((resolve) => setTimeout(resolve, 350));
                const target = run.monsters.find((m) => !m.dead) || null;
                const entry = target ? impl.monsters.get(target.id) : null;
                const nearVisible = entry?.group.visible ? 1 : 0;
                let walkSeen = 0;
                let mixerAdvanced = 0;
                if (target && entry?.modelInstance) {
                    target.aggroed = true;
                    target.aggroRange = 9999;
                    target.speed = 70;
                    target.attackTimer = 1e9;
                    const before = entry.modelInstance.mixer.time;
                    await new Promise((resolve) => setTimeout(resolve, 450));
                    const walk = entry.modelInstance.actions.get('walk');
                    if (walk?.isRunning?.()) walkSeen = 1;
                    if (entry.modelInstance.mixer.time > before + 0.05) mixerAdvanced = 1;
                }
                const result = {
                    ok: farTotal > 0 && farVisible === 0 && farHidden > 0
                        && nearVisible === 1 && walkSeen === 1 ? 1 : 0,
                    farTotal,
                    farVisible,
                    farHidden,
                    nearVisible,
                    walkSeen,
                    mixerAdvanced,
                };
                window.__PM_MONSTER_VIS__ = result;
                return result;
            },
            // 闪现穿墙回归：在玩家正前方筑一格竖墙，落地必须在墙后且可站立。
            'blink.lab': async () => {
                await waitForGameReady();
                prepareSkills('sorceress');
                const g = game();
                const profile = g.app.store.get().profile;
                g.app.events.emit('game:useSkillPoint', { skillId: 'teleport' });
                await waitLoadingSettled();
                const run = g.app.store.get().run;
                if (!run) return { ok: 0, reason: 'no_run' };
                const p = run.player;
                run.monsters = [];
                run.boss = null;
                p.x = 32.5 * TILE;
                p.y = 32.5 * TILE;
                run.camera.x = p.x;
                run.camera.y = p.y;
                p.facing = { x: 1, y: 0 };
                p.hp = run.stats.maxLife;
                p.mana = run.stats.maxMana;
                p.skillCd = {};
                // 35 列一整格竖墙；紧邻的 36 列仍是可站立地面。
                for (let ty = 22; ty <= 42; ty++) run.map.tiles[ty * MAP_W + 35] = 0;
                markVisibility(run.map, p.x, p.y, run.stats.revealRadius);
                g.world.notify();
                await new Promise((resolve) => setTimeout(resolve, 80));
                const beforeX = p.x;
                g.world.debugCast(3, 1, 0);
                await new Promise((resolve) => setTimeout(resolve, 80));
                const wallRight = 36 * TILE;
                const walkable = isWalkable(run.map, p.x, p.y, p.radius);
                const result = {
                    ok: p.x > wallRight && walkable && Math.abs(p.y - 32.5 * TILE) < 1 ? 1 : 0,
                    beforeX: Math.round(beforeX),
                    afterX: Math.round(p.x),
                    wallRight,
                    crossed: p.x > wallRight ? 1 : 0,
                    walkable: walkable ? 1 : 0,
                    rank: profile?.skills?.teleport || 0,
                };
                window.__PM_BLINK_RESULT__ = result;
                return result;
            },
            // 屏幕外指引回归：把真实任务对象放到玩家南侧（相机后方），等 marker 循环更新。
            'hud.marker.behind': async () => {
                await waitForGameReady();
                const g = game();
                let state = g.app.store.get();
                if (!state.profile) {
                    const slot = g.world.firstEmptySlot();
                    g.world.startNewGame('sorceress', slot < 0, slot >= 0 ? slot : undefined);
                }
                state = g.app.store.get();
                if (state.area === 'camp') g.world.enterDungeon(1);
                await waitLoadingSettled();
                const profile = g.app.store.get().profile;
                if (profile?.tutorial?.active) g.world.tutorial.skip();
                const run = g.app.store.get().run;
                if (!run) return { ok: false, reason: 'no_run' };
                if (run.quests?.mainActive !== true) g.world.onTutorialFinished?.('done');
                const object = (run.interactables || []).find((entry) => entry.role === 'main' && entry.kind !== 'echo_fragment')
                    || (run.interactables || [])[0];
                if (!object) return { ok: false, reason: 'no_target' };
                run.player.x = object.x;
                run.player.y = object.y - 1400;
                run.camera.x = run.player.x;
                run.camera.y = run.player.y;
                run.player.hp = run.stats.maxLife;
                run.player.invuln = Math.max(run.player.invuln || 0, 1500);
                markVisibility(run.map, run.player.x, run.player.y, run.stats.revealRadius);
                g.world.notify();
                await new Promise((resolve) => setTimeout(resolve, 550));
                return {
                    ok: true,
                    targetKind: object.kind || '',
                    targetY: Math.round(object.y),
                    playerY: Math.round(run.player.y),
                    targetSouth: object.y > run.player.y ? 1 : 0,
                    mainActive: run.quests?.mainActive === true,
                };
            },
            // 回响祝福动作放在最前，避免被预览桥的能力数量上限截断。
            'blessing.enter': (args) => {
                const a = parseArgs(args);
                const g = game();
                if (!g.app.store.get().profile) g.world.debugStart(a.classId || 'sorceress');
                g.world.enterDungeon(Number(a.depth) || 1, { draft: true });
                const s = g.world.snapshot();
                return { depth: s.depth, draftOpen: s.blessingDraftOpen };
            },
            'blessing.shrine.prepare': () => {
                const g = game();
                const run = g.app.store.get().run;
                if (!run) return { ok: false, reason: 'no_run' };
                const target = (run.interactables || []).find((entry) => entry.kind === 'blessing_shrine' && entry.state === 'idle');
                if (!target) return { ok: false, reason: 'no_shrine', shrines: (run.interactables || []).filter((entry) => entry.kind === 'blessing_shrine').length };
                run.player.x = target.x;
                run.player.y = target.y + 28;
                run.player.invuln = Math.max(run.player.invuln || 0, 2000);
                run.camera.x = run.player.x;
                run.camera.y = run.player.y;
                markVisibility(run.map, run.player.x, run.player.y, run.stats.revealRadius);
                g.world.notify();
                return { ok: true, uid: target.uid, x: Math.round(target.x), y: Math.round(target.y) };
            },
            'blessing.shrine.open': () => {
                const g = game();
                const run = g.app.store.get().run;
                if (!run) return { ok: false, reason: 'no_run' };
                const target = (run.interactables || []).find((entry) => entry.kind === 'blessing_shrine' && entry.state === 'idle');
                if (!target) return { ok: false, reason: 'no_shrine' };
                const result = g.world.requestInteract('test', target.uid);
                return { ok: result.ok === true, reason: result.reason || '', draftOpen: !!g.app.store.get().ui.blessingDraft };
            },
            'blessing.kill': () => {
                const g = game();
                const run = g.app.store.get().run;
                if (!run) return { ok: false, reason: 'no_run' };
                if (g.app.store.get().profile.tutorial) g.app.store.get().profile.tutorial = null;
                run.player.invuln = 0;
                g.world.damagePlayer(run, 999999, 'physical', '祝福自测');
                const s = g.world.snapshot();
                const death = g.app.store.get().ui.death;
                return {
                    ok: true,
                    screen: s.screen,
                    count: s.blessingCount,
                    runGuardActive: s.runGuardActive,
                    deathBlessings: death?.blessings?.count || 0,
                    deathNew: death?.blessingNew || 0,
                };
            },
            'blessing.revive': () => {
                const g = game();
                g.world.reviveToCamp();
                const s = g.world.snapshot();
                return { area: s.area, count: s.blessingCount, runGuardActive: s.runGuardActive };
            },
            'blessing.shrine.resolve': () => {
                const g = game();
                const draft = g.app.store.get().ui.blessingDraft;
                if (!draft || draft.source !== 'shrine' || !draft.options.length) {
                    return { ok: false, reason: 'no_shrine_draft' };
                }
                g.world.selectBlessingDraft(draft.options[0].uid);
                const result = g.world.confirmBlessingDraft();
                const s = g.world.snapshot();
                return { ok: result.ok === true, count: s.blessingCount, depth: s.depth };
            },
            'blessing.descend': () => {
                const g = game();
                const run = g.app.store.get().run;
                if (!run) return { ok: false, reason: 'no_run' };
                const runtime = run.blessings;
                const before = { depth: run.depth, count: g.world.snapshot().blessingCount, runId: run.runId };
                // 等价于 commitFloorClear 已解锁下一层；不修改 depth 以外的成长数值。
                g.app.store.get().profile.maxDepth = Math.max(g.app.store.get().profile.maxDepth, run.depth + 1);
                run.exitActive = true;
                run.cleared = true;
                g.world.descend();
                const after = g.app.store.get().run;
                return {
                    ok: !!after,
                    before,
                    afterDepth: after?.depth || 0,
                    afterCount: after ? after.blessings.instances.length : 0,
                    sameRuntime: !!after && after.blessings === runtime,
                };
            },
            'blessing.camp.blocked': () => {
                const g = game();
                g.world.openPanel('camp');
                const s = g.world.snapshot();
                return { area: s.area, openPanel: s.openPanel, depth: s.depth };
            },
            // 首局黄金十分钟：新建角色 → 初始祝福草稿 → 真实击杀入门精英与守门者。
            'opening.lab': async () => {
                await waitForGameReady();
                const g = game();
                g.world.debugStart('sorceress');
                g.world.enterDungeon(1, { draft: true });
                await waitLoadingSettled();
                const draft = g.app.store.get().ui.blessingDraft;
                const draftRarities = (draft?.options || []).map((opt) => opt.rarity);
                const draftHasRare = (draft?.options || []).some((opt) => (
                    ['rare', 'epic', 'legendary'].includes(opt.rarity)
                ));
                g.world.closeBlessingDraft({ silent: true });
                g.world.startRun(g.app.store.get().profile, 1, { initialBlessings: [] });
                const profile = g.app.store.get().profile;
                const run = g.app.store.get().run;
                if (!profile || !run) return { ok: false, reason: 'no_run' };
                // 把首次祝福草稿的只读结果留在 run 上，关闭草稿后仍可核验。
                run.openingDraft = {
                    guarantee: draft?.guaranteeRarity || '',
                    rarities: draftRarities,
                    hasRare: draftHasRare,
                };
                const elite = run.monsters.find((m) => m.isElite && !m.isBoss);
                if (!elite) return { ok: false, reason: 'no_opening_elite' };
                g.world.killMonster(run, elite);
                const first = run.openingFirstMagic || null;
                const firstItem = first?.groundId
                    ? (run.groundItems || []).find((entry) => entry.id === first.groundId)?.item || null
                    : null;
                const boss = run.boss;
                if (boss) g.world.killMonster(run, boss);
                const guardian = run.openingGuardian || null;
                const guardianItem = guardian?.groundId
                    ? (run.groundItems || []).find((entry) => entry.id === guardian.groundId)?.item || null
                    : null;
                const s = g.world.snapshot();
                return {
                    ok: !!(first && guardian),
                    draftGuarantee: draft?.guaranteeRarity || '',
                    draftRarities,
                    draftHasRare,
                    openingElite: elite.openingElite === true,
                    firstMagic: first?.name || '',
                    firstMagicRarity: first?.rarity || '',
                    firstMagicReq: firstItem?.req || 0,
                    firstMagicSlot: firstItem?.slot || '',
                    firstMagicUsable: firstItem
                        ? canEquip(firstItem, profile.classId, profile.level).ok
                        : false,
                    guardian: guardian?.name || '',
                    guardianRarity: guardian?.rarity || '',
                    guardianReq: guardianItem?.req || 0,
                    guardianShown: s.openingGuardianShown,
                    milestoneFirstMagic: s.milestones?.firstMagicDrop === true,
                    milestoneFirstBlessing: s.milestones?.firstBlessing === true,
                    milestoneFirstGuardian: s.milestones?.firstGuardian === true,
                    guardianEffect: !!(run.lastEffects?.pillar && run.lastEffects?.nova),
                };
            },
            // 断点续玩：真实开局、保存层间检查点、从存储恢复并核对种子/层数/祝福。
            'checkpoint.lab': async () => {
                await waitForGameReady();
                const g = game();
                g.world.debugStart('sorceress');
                g.world.enterDungeon(1, { draft: true });
                const draft = g.app.store.get().ui.blessingDraft;
                if (!draft?.options?.length) return { ok: false, reason: 'no_draft' };
                g.world.selectBlessingDraft(draft.options[0].uid);
                g.world.confirmBlessingDraft();
                await waitLoadingSettled();
                const beforeRun = g.app.store.get().run;
                const profile = g.app.store.get().profile;
                if (!beforeRun || !profile) return { ok: false, reason: 'no_run' };
                g.world.refreshRunCheckpoint();
                const checkpointBefore = g.app.store.get().runCheckpoint;
                const before = {
                    seed: beforeRun.seed,
                    depth: beforeRun.depth,
                    blessings: beforeRun.blessings ? beforeRun.blessings.instances.length : 0,
                    gold: profile.gold,
                    inventory: profile.inventory.length,
                };
                const resumed = g.world.resumeRunCheckpoint();
                await waitLoadingSettled();
                const afterRun = g.app.store.get().run;
                const after = {
                    seed: afterRun?.seed || 0,
                    depth: afterRun?.depth || 0,
                    blessings: afterRun?.blessings ? afterRun.blessings.instances.length : 0,
                    gold: profile.gold,
                    inventory: profile.inventory.length,
                };
                return {
                    ok: resumed.ok === true
                        && before.seed === after.seed
                        && before.depth === after.depth
                        && before.blessings === after.blessings
                        && afterRun?.checkpointSpent === true
                        && !g.app.store.get().runCheckpoint,
                    beforeSeed: before.seed,
                    afterSeed: after.seed,
                    beforeDepth: before.depth,
                    afterDepth: after.depth,
                    beforeBlessings: before.blessings,
                    afterBlessings: after.blessings,
                    checkpointDepth: checkpointBefore?.depth || 0,
                    checkpointSource: checkpointBefore?.source || '',
                    checkpointCleared: !g.app.store.get().runCheckpoint,
                    checkpointSpent: afterRun?.checkpointSpent === true,
                    goldKept: before.gold === after.gold,
                    inventoryKept: before.inventory === after.inventory,
                };
            },
            // 断点续玩 UI：保留真实检查点并打开营地远征页，验证继续入口可见。
            'checkpoint.ui': async () => {
                await waitForGameReady();
                const g = game();
                g.world.debugStart('sorceress');
                g.world.enterDungeon(1, { draft: true });
                const draft = g.app.store.get().ui.blessingDraft;
                if (!draft?.options?.length) return { ok: false, reason: 'no_draft' };
                g.world.selectBlessingDraft(draft.options[0].uid);
                g.world.confirmBlessingDraft();
                await waitLoadingSettled();
                g.world.saveCurrentRunCheckpoint('ui-test');
                g.world.world.run = null;
                g.world.world.area = 'camp';
                g.world.world.screen = 'camp';
                g.world.enterCamp('ui-test');
                g.world.refreshRunCheckpoint();
                g.ui.local.campTab = 'expedition';
                g.world.openCampPanel('expedition');
                g.ui.renderPanel(true);
                return {
                    ok: !!g.app.store.get().runCheckpoint,
                    depth: g.app.store.get().runCheckpoint?.depth || 0,
                    panel: g.app.store.get().ui.openPanel || '',
                    campTab: g.ui.local.campTab,
                };
            },
            // 死亡再来一局：真实开始首层、真实受伤死亡，随后由界面按钮重新进入同层祝福选择。
            'death.prepare': async () => {
                await waitForGameReady();
                const g = game();
                g.world.debugStart('sorceress');
                g.world.enterDungeon(1, { draft: true });
                const draft = g.app.store.get().ui.blessingDraft;
                if (!draft?.options?.length) return { ok: false, reason: 'no_draft' };
                g.world.selectBlessingDraft(draft.options[0].uid);
                g.world.confirmBlessingDraft();
                await waitLoadingSettled();
                const run = g.app.store.get().run;
                const profile = g.app.store.get().profile;
                if (!run || !profile) return { ok: false, reason: 'no_run' };
                if (profile.tutorial) profile.tutorial = null;
                run.player.invuln = 0;
                const depth = run.depth;
                g.world.damagePlayer(run, 999999, 'physical', '自测死亡');
                const death = g.app.store.get().ui.death;
                return {
                    ok: !!death,
                    depth,
                    screen: g.app.store.get().screen,
                    deathOpen: !!death,
                };
            },
            // 余烬复燃后再次真实死亡：验证第二次不可用。
            'death.kill': async () => {
                await waitForGameReady();
                const g = game();
                const run = g.app.store.get().run;
                const profile = g.app.store.get().profile;
                if (!run || !profile) return { ok: false, reason: 'no_run' };
                if (profile.tutorial) profile.tutorial = null;
                run.player.invuln = 0;
                g.world.damagePlayer(run, 999999, 'physical', '自测复燃后死亡');
                return { ok: !!g.app.store.get().ui.death, depth: run.depth };
            },
            // 金币不足：新开一层并清空金币后真实死亡，验证复燃禁用与原因。
            'death.lowgold': async () => {
                await waitForGameReady();
                const g = game();
                g.world.debugStart('sorceress');
                g.world.enterDungeon(1);
                await new Promise((resolve) => setTimeout(resolve, 300));
                await waitLoadingSettled(20000);
                const run = g.app.store.get().run;
                const profile = g.app.store.get().profile;
                if (!run || !profile) return { ok: false, reason: 'no_run' };
                if (profile.tutorial) profile.tutorial = null;
                profile.gold = 0;
                run.player.invuln = 0;
                g.world.damagePlayer(run, 999999, 'physical', '自测金币不足');
                const quote = g.app.store.get().ui.death?.revive;
                return {
                    ok: !!g.app.store.get().ui.death,
                    gold: profile.gold,
                    cost: quote?.cost || 0,
                    available: quote?.available === true,
                    reason: quote?.reason || '',
                };
            },
            // 营地页签链路：真实进入营地并打开远征页，供后续点击目标/周常页签。
            'camp.tabs.lab': async () => {
                await waitForGameReady();
                const g = game();
                g.world.debugStart('sorceress');
                await new Promise((resolve) => setTimeout(resolve, 100));
                if (g.ui?.local) {
                    g.ui.local.campTab = 'expedition';
                    g.ui.local.panelSig = '';
                }
                g.world.openCampPanel('expedition');
                g.world.refreshUI();
                return {
                    ok: g.app.store.get().ui.openPanel === 'camp' && g.ui?.local?.campTab === 'expedition',
                    panel: g.app.store.get().ui.openPanel || '',
                    tab: g.ui?.local?.campTab || '',
                };
            },
            // 回响手册链路：真实图鉴获得 → 兑换称号 → HUD 与面板同步生效。
            'echo.lab': async () => {
                await waitForGameReady();
                const g = game();
                g.world.debugStart('sorceress');
                await new Promise((resolve) => setTimeout(resolve, 80));
                const profile = g.app.store.get().profile;
                if (!profile) return { ok: false, reason: 'no_profile' };
                profile.echoHandbook = createEchoHandbook();
                const before = echoPoints(profile);
                const rng = createRng(makeSeed());
                const granted = [];
                for (let i = 0; i < 3; i++) {
                    const item = createUniqueItem(rng, UNIQUES[i], 30);
                    const result = addToInventory(profile, item);
                    if (result.ok) granted.push(item.name);
                }
                const gained = echoPoints(profile) - before;
                if (g.ui?.local) g.ui.local.campTab = 'handbook';
                g.world.openPanel('camp');
                g.world.refreshUI();
                const buy = g.world.buyEchoCosmetic('title_wanderer');
                g.world.closePanel();
                g.world.refreshUI();
                const titleBadge = typeof document !== 'undefined'
                    ? (document.querySelector('#de-title-badge')?.textContent || '') : '';
                if (g.ui?.local) g.ui.local.campTab = 'handbook';
                g.world.openPanel('camp');
                g.world.refreshUI();
                const sum = echoSummary(profile);
                return {
                    ok: granted.length === 3 && gained >= 30 && buy.ok === true
                        && sum.equipped.title?.id === 'title_wanderer'
                        && titleBadge.includes('拾烬旅人'),
                    granted,
                    gained,
                    points: sum.points,
                    ownedCount: sum.ownedCount,
                    equippedTitle: sum.equipped.title?.id || '',
                    titleBadge,
                };
            },
            // Boss 专属掉落：真实击杀守门者，核对首杀必掉与领取记录。
            'boss.exclusive': async () => {
                await waitForGameReady();
                const g = game();
                g.world.debugStart('sorceress');
                g.world.enterDungeon(1, { draft: true });
                const draft = g.app.store.get().ui.blessingDraft;
                if (!draft?.options?.length) return { ok: false, reason: 'no_draft' };
                g.world.selectBlessingDraft(draft.options[0].uid);
                g.world.confirmBlessingDraft();
                await waitLoadingSettled();
                const profile = g.app.store.get().profile;
                if (profile?.tutorial) profile.tutorial = null;
                const run = g.app.store.get().run;
                if (!run?.boss) return { ok: false, reason: 'no_boss' };
                const bossKey = run.boss.key;
                g.world.killMonster(run, run.boss);
                const drop = run.bossExclusive || null;
                const item = drop?.groundId
                    ? run.groundItems.find((entry) => entry.id === drop.groundId)?.item || null
                    : null;
                return {
                    ok: !!drop && !!item && item.rarity === 'unique' && item.bossExclusive === true,
                    bossKey,
                    expectedName: bossSpecialDropForDepth(run.depth)?.name || '',
                    dropName: drop?.name || '',
                    first: drop?.first === true,
                    rarity: item?.rarity || '',
                    itemBossExclusive: item?.bossExclusive === true,
                    claimed: profile.bossExclusiveKeys?.includes(bossKey) === true,
                    claimedCount: profile.bossExclusiveKeys?.length || 0,
                };
            },
            // 装备词缀合并：给真实装备追加与既有词缀同属性的固定词条，再打开详情。
            'stats.merge.lab': async () => {
                await waitForGameReady();
                const g = game();
                g.world.debugStart('sorceress');
                g.world.enterDungeon(1, { draft: true });
                const draft = g.app.store.get().ui.blessingDraft;
                if (!draft?.options?.length) return { ok: false, reason: 'no_draft' };
                g.world.selectBlessingDraft(draft.options[0].uid);
                g.world.confirmBlessingDraft();
                await waitLoadingSettled();
                const profile = g.app.store.get().profile;
                const runeItem = createEquipment(createRng(makeSeed()), 5, 'magic', 'boots0');
                const affix = (runeItem.affixes || []).find((entry) => entry.stat !== 'sockets')
                    || { stat: 'life', value: 12 };
                // 制造真实的重复来源：一条词缀 + 一条同属性固定词条。
                runeItem.mods = [{ stat: affix.stat, value: 7 }];
                profile.inventory.unshift(runeItem);
                g.ui.local.selectedItemId = runeItem.id;
                g.world.openPanel('inventory');
                g.ui.refreshInventoryDetail();
                g.world.notify();
                return {
                    ok: true,
                    itemId: runeItem.id,
                    stat: affix.stat,
                    affixValue: affix.value,
                    modValue: 7,
                };
            },
            // 词缀重铸：在营地面板里准备一件 20 物等稀有靴子与足额金币，并打开详情。
            'reroll.lab': async () => {
                await waitForGameReady();
                const g = game();
                g.world.debugStart('sorceress');
                const profile = g.app.store.get().profile;
                if (!profile) return { ok: false, reason: 'no_profile' };
                const rng = createRng(makeSeed());
                const item = createEquipment(rng, 20, 'rare', 'boots1');
                const added = addToInventory(profile, item);
                if (!added.ok) return { ok: false, reason: added.reason || 'inventory_full' };
                profile.gold = 1000;
                g.ui.local.selectedItemId = item.id;
                g.world.openPanel('inventory');
                g.ui.refreshInventoryDetail();
                g.world.refreshUI();
                return { ok: true, itemId: item.id, cost: affixRerollCost(item), gold: profile.gold };
            },
            // 拾烬者等级：真实加经验跨级，校验等级/加成并打开营地远征页。
            'ember.lab': async () => {
                await waitForGameReady();
                const g = game();
                g.world.debugStart('sorceress');
                // 新角色首帧会启动模型预热；等真实加载结束再打开营地面板，避免截图被加载遮罩覆盖。
                await new Promise((resolve) => setTimeout(resolve, 500));
                await waitLoadingSettled(20000);
                const profile = g.app.store.get().profile;
                if (!profile) return { ok: false, reason: 'no_profile' };
                const before = emberProgress(profile);
                const grant = g.world.grantEmberXp(300, 'lab');
                g.ui.local.campTab = 'progress';
                g.ui.local.panelSig = '';
                g.world.openCampPanel('progress');
                g.world.refreshUI();
                const after = emberProgress(profile);
                const stats = deriveStats(profile, { buffs: [] });
                return {
                    ok: grant.ok === true && after.level > before.level,
                    before: before.level,
                    after: after.level,
                    xp: after.xp,
                    goldFind: Math.round(stats.goldFind || 0),
                    magicFind: Math.round(stats.magicFind || 0),
                    panel: g.app.store.get().ui.openPanel || '',
                    tab: g.ui?.local?.campTab || '',
                };
            },
            // 周常裂隙：真实累计三种目标进度并领取一个，校验金币与经验。
            'weekly.lab': async () => {
                await waitForGameReady();
                const g = game();
                g.world.debugStart('sorceress');
                await new Promise((resolve) => setTimeout(resolve, 500));
                await waitLoadingSettled(20000);
                const profile = g.app.store.get().profile;
                if (!profile) return { ok: false, reason: 'no_profile' };
                const before = profile.gold;
                for (let i = 0; i < 3; i++) g.world.bumpWeeklyGoal('floors');
                for (let i = 0; i < 2; i++) g.world.bumpWeeklyGoal('bosses');
                for (let i = 0; i < 2; i++) g.world.bumpWeeklyGoal('codex');
                const claim = g.world.claimWeeklyGoal('floors');
                g.ui.local.campTab = 'progress';
                g.ui.local.panelSig = '';
                g.world.openCampPanel('progress');
                g.world.refreshUI();
                return {
                    ok: claim.ok === true,
                    goldBefore: before,
                    goldAfter: profile.gold,
                    claimed: claim.ok ? claim.goal.id : '',
                    floors: profile.weekly?.progress?.floors || 0,
                    bosses: profile.weekly?.progress?.bosses || 0,
                    codex: profile.weekly?.progress?.codex || 0,
                    level: emberProgress(profile).level,
                };
            },
            // 随机事件房：新建角色直入第 1 层，真实靠近并交互一次诅咒宝箱。
            'event.lab': async () => {
                await waitForGameReady();
                const g = game();
                g.world.debugStart('sorceress');
                const profile = g.app.store.get().profile;
                if (!profile) return { ok: false, reason: 'no_profile' };
                g.world.debugEventType = 'cursed_chest';
                g.world.enterDungeon(1);
                await waitLoadingSettled(20000);
                const fresh = g.app.store.get().profile;
                const run = g.app.store.get().run;
                if (!fresh || !run) return { ok: false, reason: 'no_run' };
                if (fresh.tutorial?.active) g.world.tutorial.skip();
                let target = (run.interactables || []).find((entry) => (
                    entry.kind === 'random_event' && entry.state === 'idle' && entry.available === true
                ));
                if (!target) return { ok: false, reason: 'no_event', event: run.event?.id || '' };
                let spot = null;
                for (const [dx, dy] of [[0, 40], [40, 0], [-40, 0], [0, -40], [0, 64], [64, 0]]) {
                    const x = target.x + dx;
                    const y = target.y + dy;
                    if (isWalkable(run.map, x, y, 13) && hasLineOfSight(run.map, x, y, target.x, target.y)) {
                        spot = { x, y };
                        break;
                    }
                }
                if (!spot) return { ok: false, reason: 'no_stand' };
                run.player.x = spot.x;
                run.player.y = spot.y;
                run.camera.x = spot.x;
                run.camera.y = spot.y;
                run.player.invuln = Math.max(run.player.invuln || 0, 2500);
                g.world.notify();
                const goldBefore = fresh.gold;
                const result = g.world.requestInteract('test', target.uid);
                await new Promise((resolve) => setTimeout(resolve, 240));
                g.ui?.updateTargetMarkers?.();
                const snap = eventSnapshot(run);
                // 若宝箱掉出装备，用真实拾取入口取走，证明奖励可被拿到。
                let picked = '';
                const ground = (run.groundItems || []).find((entry) => (
                    Math.hypot(entry.x - run.player.x, entry.y - run.player.y) <= 110
                ));
                if (ground) {
                    g.world.pickup(ground.id);
                    picked = ground.item?.name || '';
                }
                const prompt = g.world.world.view.prompt || '';
                return {
                    ok: result?.ok === true && snap.resolved === true,
                    event: snap.id,
                    objects: snap.objects,
                    active: snap.active,
                    goldBefore,
                    goldAfter: fresh.gold,
                    goldGain: snap.goldGain,
                    item: snap.itemName,
                    picked,
                    groundItems: run.groundItems.length,
                    promptHasEvent: prompt.includes('诅咒宝箱') || prompt.includes('事件'),
                    prompt,
                    depth: run.depth,
                };
            },
            // 职业试玩：真实启动临时档案，自动技能打木桩后从试玩直接进入第 1 层。
            'classdemo.lab': async () => {
                await waitForGameReady();
                const g = game();
                if (g.world.world.run || g.world.world.area !== 'menu') {
                    g.world.toMenu();
                    await waitLoadingSettled(8000);
                }
                const start = g.world.startClassDemo('sorceress');
                if (!start.ok) {
                    window.__PM_CLASS_DEMO__ = { started: false, reason: start.reason || '' };
                    return { ok: false, reason: start.reason || '' };
                }
                await new Promise((resolve) => setTimeout(resolve, 500));
                await waitLoadingSettled(20000);
                await new Promise((resolve) => setTimeout(resolve, 2500));
                const demo = g.world.world.demoState;
                const run = g.app.store.get().run;
                const dummy = (run?.monsters || []).find((entry) => entry.demoDummy);
                const casts = demo?.casts || 0;
                const ticks = demo?.ticks || 0;
                if (g.world.world.demoState?.active) g.world.finishClassDemo();
                const next = g.world.startFromClassDemo();
                await new Promise((resolve) => setTimeout(resolve, 300));
                await waitLoadingSettled(20000);
                const draftOpened = !!g.app.store.get().ui.blessingDraft;
                if (draftOpened) {
                    const draft = g.app.store.get().ui.blessingDraft;
                    if (draft?.options?.length) {
                        g.world.selectBlessingDraft(draft.options[0].uid);
                        g.world.confirmBlessingDraft();
                        await new Promise((resolve) => setTimeout(resolve, 300));
                        await waitLoadingSettled(20000);
                    }
                }
                const profile = g.app.store.get().profile;
                const after = g.app.store.get().run;
                const result = {
                    ok: start.ok === true && next.ok === true && !!profile && after?.depth === 1 && casts > 0,
                    started: true,
                    classId: profile?.classId || '',
                    casts,
                    ticks,
                    dummyPresent: !!dummy,
                    dummyHp: Math.round(dummy?.hp || 0),
                    dummyMaxHp: Math.round(dummy?.maxHp || 0),
                    depth: after?.depth || 0,
                    area: g.app.store.get().area || '',
                    tutorialStep: profile?.tutorial?.step || '',
                    draftOpened,
                };
                window.__PM_CLASS_DEMO__ = result;
                return result;
            },
            // 两段式教学：新建角色首局从 move 开始，全部步骤可跳过且不补发。
            'tutorial.split.lab': async () => {
                await waitForGameReady();
                const g = game();
                g.world.debugStart('sorceress');
                const profile = g.app.store.get().profile;
                g.world.enterDungeon(1);
                await new Promise((resolve) => setTimeout(resolve, 300));
                await waitLoadingSettled(20000);
                const t = g.app.store.get().profile?.tutorial;
                const run = g.app.store.get().run;
                const before = {
                    inventory: profile?.inventory.length || 0,
                    gold: profile?.gold || 0,
                    hp: profile?.potions?.hp || 0,
                    ground: run?.groundItems?.length || 0,
                };
                const initial = { step: t?.step || '', phase: t?.phase || '', active: t?.active === true };
                g.app.events.emit('tutorial:skip');
                await new Promise((resolve) => setTimeout(resolve, 120));
                const after = g.app.store.get().profile?.tutorial;
                const rewardDelta = (profile.inventory.length - before.inventory)
                    + ((profile.potions?.hp || 0) - before.hp)
                    + ((run?.groundItems?.length || 0) - before.ground);
                const result = {
                    ok: initial.step === 'move' && initial.phase === 'basics' && initial.active === true
                        && after?.step === 'skipped' && after?.active === false
                        && after?.basicsDone === true && after?.craftDone === true
                        && rewardDelta === 0 && after?.earned !== true,
                    step: after?.step || '',
                    phase: after?.phase || '',
                    active: after?.active === true,
                    basicsDone: after?.basicsDone === true,
                    craftDone: after?.craftDone === true,
                    basicsSteps: TUTORIAL_BASICS_STEPS.length,
                    craftSteps: TUTORIAL_CRAFT_STEPS.length,
                    rewardDelta,
                    goldDelta: (profile?.gold || 0) - before.gold,
                    initialStep: initial.step,
                };
                window.__PM_TUTORIAL_SPLIT__ = result;
                return result;
            },
            // 进阶课触发：基础课完成且持有 2 枚符文时，回营地接上符文/熔炉步骤。
            'tutorial.craft.lab': async () => {
                await waitForGameReady();
                const g = game();
                g.world.debugStart('sorceress');
                const profile = g.app.store.get().profile;
                if (!profile?.tutorial) return { ok: false, reason: 'no_tutorial' };
                profile.tutorial.basicsDone = true;
                profile.tutorial.craftDone = false;
                profile.tutorial.phase = 'complete';
                profile.tutorial.step = 'done';
                profile.tutorial.active = false;
                profile.tutorial.earned = true;
                profile.stackInventory['rune:Tir'] = (profile.stackInventory['rune:Tir'] || 0) + 1;
                profile.stackInventory['rune:El'] = (profile.stackInventory['rune:El'] || 0) + 1;
                g.world.enterCamp('travel');
                const t = g.app.store.get().profile?.tutorial;
                return {
                    ok: t?.phase === 'craft' && t?.step === 'socket1' && t?.active === true,
                    phase: t?.phase || '',
                    step: t?.step || '',
                    active: t?.active === true,
                    runes: g.world.tutorial.runeCount(),
                };
            },
            // 挑战层词缀：固定种子进入第 10 层，校验词缀、HUD 与玩家加成。
            'challenge.lab': async () => {
                await waitForGameReady();
                const g = game();
                g.world.debugStart('sorceress');
                await new Promise((resolve) => setTimeout(resolve, 500));
                await waitLoadingSettled(20000);
                const profile = g.app.store.get().profile;
                if (!profile) return { ok: false, reason: 'no_profile' };
                profile.maxDepth = Math.max(profile.maxDepth || 1, 15);
                const expected = challengeForDepth(10, 12345);
                g.world.startRun(profile, 10, { seed: 12345 });
                // 第 10 层首次生成会加载新的怪物模型；等真实加载结束再截图与读取 HUD。
                await new Promise((resolve) => setTimeout(resolve, 500));
                await waitLoadingSettled(20000);
                g.world.refreshUI();
                const run = g.app.store.get().run;
                const affix = run?.challenge;
                return {
                    ok: !!affix && affix.id === expected?.id,
                    expectedId: expected?.id || '',
                    id: affix?.id || '',
                    name: affix?.name || '',
                    depth: run?.depth || 0,
                    hud: document.querySelector('#de-depth')?.textContent || '',
                    goldFind: Math.round(run?.stats?.goldFind || 0),
                    magicFind: Math.round(run?.stats?.magicFind || 0),
                    monsters: run?.monsters?.length || 0,
                };
            },
            // 装备图鉴：通过真实 addToInventory 入口获得暗金与套装，再打开图鉴面板。
            'collection.lab': async () => {
                await waitForGameReady();
                const g = game();
                g.world.debugStart('sorceress');
                const profile = g.app.store.get().profile;
                if (!profile) return { ok: false, reason: 'no_profile' };
                const rng = createRng(makeSeed());
                const granted = [];
                for (let i = 0; i < 4; i++) {
                    const item = createUniqueItem(rng, UNIQUES[i], 30);
                    const result = addToInventory(profile, item);
                    if (result.ok) granted.push(item.name);
                }
                const set = SETS[0];
                const setItem = createSetItem(rng, set, set.pieces[0], 25);
                if (addToInventory(profile, setItem).ok) granted.push(setItem.name);
                g.world.openPanel('collection');
                g.world.refreshUI();
                return {
                    ok: granted.length === 5,
                    granted,
                    total: (profile.itemCodex?.uniques?.length || 0) + (profile.itemCodex?.sets?.length || 0),
                };
            },
            // 支线火盆回归：强制 SID03，接取并真实交互一座火盆，读取状态与目标指引。
            'side.brazier.lab': async () => {
                await waitForGameReady();
                const g = game();
                g.world.debugStart('sorceress');
                g.world.debugSideTemplates = ['SID03'];
                g.world.enterDungeon(1, { draft: true });
                const draft = g.app.store.get().ui.blessingDraft;
                if (!draft?.options?.length) return { ok: false, reason: 'no_draft' };
                g.world.selectBlessingDraft(draft.options[0].uid);
                g.world.confirmBlessingDraft();
                g.world.debugSideTemplates = null;
                await waitLoadingSettled();
                const profile = g.app.store.get().profile;
                if (profile?.tutorial?.active) g.world.tutorial.skip();
                const run = g.app.store.get().run;
                const side = (run?.quests?.targets || []).find((entry) => entry.templateId === 'SID03');
                if (!side) return { ok: false, reason: 'no_sid03' };
                if (side.state === 'offered' || side.state === 'abandoned') g.world.acceptQuestSide(side.uid);
                if (side.state !== 'accepted') return { ok: false, reason: `side_${side.state}` };
                const object = (run.interactables || []).find((entry) => (
                    entry.role === 'side' && entry.ownerQuestUid === side.uid
                    && entry.available === true && entry.state === 'idle'
                ));
                if (!object) return { ok: false, reason: 'no_brazier' };
                let spot = null;
                for (const [dx, dy] of [[0, 40], [40, 0], [-40, 0], [0, -40], [0, 60], [60, 0]]) {
                    const x = object.x + dx;
                    const y = object.y + dy;
                    if (isWalkable(run.map, x, y, 13) && hasLineOfSight(run.map, x, y, object.x, object.y)) {
                        spot = { x, y };
                        break;
                    }
                }
                if (!spot) return { ok: false, reason: 'no_stand' };
                run.player.x = spot.x;
                run.player.y = spot.y;
                run.camera.x = spot.x;
                run.camera.y = spot.y;
                run.player.invuln = Math.max(run.player.invuln || 0, 2500);
                g.world.notify();
                const result = g.world.requestInteract('test', object.uid);
                // 引导型交互由真实主循环推进；等待完成后再读取状态。
                for (let i = 0; i < 30 && object.state !== 'done'; i++) {
                    await new Promise((resolve) => setTimeout(resolve, 100));
                }
                g.ui?.updateTargetMarkers?.();
                return {
                    ok: result?.ok === true || object.state === 'done',
                    uid: object.uid,
                    requestOk: result?.ok === true,
                    channeling: result?.channeling === true,
                    objectState: object.state,
                    objectAvailable: object.available === true,
                };
            },
            ...questContract.actions,
            ...stackContract.actions,
            ...audioContract.actions,
            'combat.prepare': (args) => prepareCombat(args),
            'game.start': (args) => {
                const a = parseArgs(args);
                game().world.debugStart(a.classId || 'sorceress');
                return game().world.snapshot();
            },
            'game.startSlot': (args) => {
                const a = parseArgs(args);
                game().world.startNewGame(a.classId || 'sorceress', false, Number(a.slot) || 0);
                return game().world.snapshot();
            },
            'game.selectSlot': (args) => {
                const a = parseArgs(args);
                game().world.selectSlot(Number(a.slot) || 0);
                return game().world.snapshot();
            },
            'game.continueSlot': (args) => {
                const a = parseArgs(args);
                game().world.continueGame(Number(a.slot) || 0);
                return game().world.snapshot();
            },
            'game.deleteSlot': (args) => {
                const a = parseArgs(args);
                game().world.deleteSlot(Number(a.slot) || 0);
                return game().world.snapshot();
            },
            'game.toMenu': () => {
                game().world.toMenu();
                return game().world.snapshot();
            },
            'game.arena': () => game().world.debugArena('sorceress'),
            'game.lab': () => game().world.debugItemLab(),
            'game.pickupnear': () => {
                const g = game();
                if (!g.world.world.run) g.world.debugStart('paladin');
                return g.world.debugPickupNearby();
            },
            'game.movepad': async () => {
                const pad = document.querySelector('#de-move-pad');
                const run = game().world.world.run;
                if (!pad || !run) return { ok: false, reason: 'not_ready' };
                const rect = pad.getBoundingClientRect();
                const sx = rect.left + rect.width * 0.62;
                const sy = rect.top + rect.height * 0.58;
                const target = document.elementFromPoint(sx, sy);
                if (!target || !pad.contains(target)) {
                    return { ok: false, reason: 'blocked', target: target?.className || '' };
                }
                const win = window;
                const pointerId = 7;
                const fire = (targetEl, type, x, y) => targetEl.dispatchEvent(new win.PointerEvent(type, {
                    bubbles: true,
                    cancelable: true,
                    composed: true,
                    pointerId,
                    pointerType: 'touch',
                    isPrimary: true,
                    button: 0,
                    buttons: type === 'pointerup' ? 0 : 1,
                    clientX: x,
                    clientY: y,
                }));
                const before = { x: run.player.x, y: run.player.y };
                fire(pad, 'pointerdown', sx, sy);
                fire(win, 'pointermove', sx + 52, sy - 36);
                await new Promise((resolve) => setTimeout(resolve, 180));
                fire(win, 'pointermove', sx + 52, sy - 36);
                await new Promise((resolve) => setTimeout(resolve, 80));
                fire(win, 'pointerup', sx + 52, sy - 36);
                const after = { x: run.player.x, y: run.player.y };
                const moved = Math.hypot(after.x - before.x, after.y - before.y);
                window.__PM_MOVE_PAD_TEST__ = {
                    ok: moved > 2,
                    moved: Math.round(moved),
                    before,
                    after,
                };
                return window.__PM_MOVE_PAD_TEST__;
            },
            'game.paidlab': () => game().world.debugPaidServiceLab(),
            'game.watchAd': async () => {
                await game().world.watchRewardAd();
                return game().world.snapshot();
            },
            'game.equipitem': () => {
                const g = game();
                if (!g.world.world.profile) g.world.debugStart('sorceress');
                return g.world.debugEquipItem();
            },
            'game.equipLightHelmet': () => {
                const g = game();
                if (!g.world.world.profile) g.world.debugStart('sorceress');
                return g.world.debugEquipLightHelmet();
            },
            'game.socketlab': () => {
                const g = game();
                if (!g.world.world.profile) g.world.debugStart('sorceress');
                return g.world.debugSocketLab();
            },
            'game.stashlab': () => {
                const g = game();
                if (!g.world.world.profile) g.world.debugStart('sorceress');
                return g.world.debugStashLab();
            },
            'game.helmetLightLab': (args) => {
                const a = parseArgs(args);
                return game().world.debugHelmetLightLab(Number(a.samples) || 250);
            },
            /** 只读诊断：当前可见/已探索格子数与玩家位置，用于定位迷雾异常。 */
            'game.visibilityprobe': () => {
                const run = game().world.world.run;
                if (!run) return { ok: false };
                let visible = 0;
                let explored = 0;
                for (let i = 0; i < run.map.visible.length; i++) {
                    if (run.map.visible[i] === 1) visible++;
                    if (run.map.explored[i] === 1) explored++;
                }
                return {
                    ok: true,
                    visible,
                    explored,
                    radius: run.stats.revealRadius || 0,
                    x: Math.round(run.player.x),
                    y: Math.round(run.player.y),
                };
            },
            'game.startSorceress': () => {
                game().world.debugStart('sorceress');
                return game().world.snapshot();
            },
            'game.startPaladin': () => {
                game().world.debugStart('paladin');
                return game().world.snapshot();
            },
            'game.startBerserker': () => {
                game().world.debugStart('berserker');
                return game().world.snapshot();
            },
            'game.startDruid': () => {
                game().world.debugStart('druid');
                return game().world.snapshot();
            },
            'game.move': (args) => {
                const a = parseArgs(args);
                game().world.debugMove(Number(a.x) || 0, Number(a.y) || 0);
                return game().world.snapshot();
            },
            'game.stop': () => {
                game().world.debugStop();
                return game().world.snapshot();
            },
            'game.attack': (args) => {
                const a = parseArgs(args);
                game().world.debugAttack(Number(a.x) || 1, Number(a.y) || 0);
                return game().world.snapshot();
            },
            'game.cast': (args) => {
                const a = parseArgs(args);
                game().world.debugCast(Number(a.index) || 0, Number(a.x) || 1, Number(a.y) || 0);
                return game().world.snapshot();
            },
            'game.learnSkill': (args) => {
                const a = parseArgs(args);
                game().app.events.emit('game:useSkillPoint', { skillId: a.skillId });
                return game().world.snapshot();
            },
            /** 只返回短确认，避免大快照序列化拖慢紧随其后的特效截图。 */
            'game.castvfx': async (args) => {
                const a = parseArgs(args);
                await waitForGameReady();
                const g = game();
                const run = g.app.store.get().run;
                const index = Number(a.index) || 0;
                const profile = g.app.store.get().profile;
                const skill = getClass(profile?.classId || 'sorceress').skills[index];
                const before = run?.projectiles.length || 0;
                g.world.debugCast(index, Number(a.x) || 1, Number(a.y) || 0);
                return {
                    ok: true,
                    index,
                    skillId: skill?.id || '',
                    rank: profile?.skills?.[skill?.id] || 0,
                    level: profile?.level || 0,
                    unlock: skill?.unlock || 0,
                    cd: run?.player.skillCd?.[skill?.id] || 0,
                    now: g.world.time || 0,
                    canAct: g.world.canCombatAct(run),
                    tutorial: g.world.tutorial?.active === true ? (g.world.tutorial?.data?.step || 'active') : 'off',
                    spawned: (run?.projectiles.length || 0) - before,
                    mana: run?.player.mana || 0,
                    effects: Object.keys(run?.lastEffects || {}).join(','),
                };
            },
            /** 视觉特效专用前态：真实升级到 10 级，并通过真实加点事件学习指定技能。 */
            'game.vfxlab': async (args) => {
                const a = parseArgs(args);
                await waitForGameReady();
                const classId = ['sorceress', 'paladin', 'berserker', 'druid'].includes(a.classId) ? a.classId : 'sorceress';
                const result = prepareSkills(classId);
                const profile = game().app.store.get().profile;
                for (const skillId of Array.isArray(a.skills) ? a.skills : []) {
                    game().app.events.emit('game:useSkillPoint', { skillId });
                }
                game().world.notify();
                // 真实战斗动作必须等首帧加载结束，否则 canCombatAct 仍为 false。
                await waitLoadingSettled();
                return { ...result, classId, skills: Object.assign({}, profile.skills) };
            },
            // 挑战榜：真实进入营地“挑战榜”页并读取平台成绩；不伪造成绩。
            'challenge.lab': async () => {
                await waitForGameReady();
                const g = game();
                let state = g.app.store.get();
                if (!state.profile) {
                    g.world.debugStart('sorceress');
                    state = g.app.store.get();
                }
                if (state.area !== 'camp') g.world.enterCamp('test');
                await waitLoadingSettled();
                g.world.openPanel('camp');
                if (g.ui?.local) {
                    g.ui.local.campTab = 'challenge';
                    g.ui.local.panelSig = '';
                }
                g.world.refreshUI();
                const loaded = await g.world.refreshChallengeBoard(true);
                g.world.refreshUI();
                const snap = g.world.challengeSnapshot();
                return {
                    ok: loaded?.ok === true,
                    reason: loaded?.reason || '',
                    error: loaded?.message || snap.error || '',
                    tab: g.ui?.local?.campTab || '',
                    panel: g.app.store.get().ui.openPanel || '',
                    ...snap,
                };
            },
            // 挑战榜：真实打开指定平台榜单页；用于验证弹层入口可用。
            'challenge.open_board': async (args) => {
                await waitForGameReady();
                const a = parseArgs(args);
                const boardId = typeof a.boardId === 'string' && a.boardId ? a.boardId : 'deepest-depth';
                const g = game();
                const result = await g.world.openChallengeBoard(boardId);
                return {
                    ok: result?.ok === true,
                    boardId,
                    code: result?.code || '',
                    message: result?.message || '',
                    opening: g.app.store.get().ui.leaderboard?.opening || '',
                };
            },
            // 挑战榜：提交真实本机档案的最深层数与单局最佳祝福数；不伪造通关用时。
            'challenge.submit_current': async () => {
                await waitForGameReady();
                const g = game();
                const state = g.app.store.get();
                if (!state.profile) return { ok: false, reason: 'no_profile' };
                const local = localChallengeRecords(state.profile, state.run);
                const result = await g.world.submitChallengeScores({
                    deepest: local.maxDepth,
                    blessingCount: local.bestBlessings,
                    depth: local.bestBlessingDepth || local.maxDepth,
                    classId: state.profile.classId,
                }, 'self-test-current');
                return {
                    ok: result?.ok === true,
                    reason: result?.reason || '',
                    code: result?.code || '',
                    message: result?.message || '',
                    submitted: result?.submitted || [],
                    local,
                };
            },
            'game.openPanel': (args) => {
                const a = parseArgs(args);
                game().app.events.emit('game:openPanel', { panel: a.panel });
                return game().app.store.get().ui.openPanel;
            },
            'game.closePanel': () => {
                game().app.events.emit('game:closePanel');
                return game().app.store.get().ui.openPanel;
            },
            'game.pickup': () => {
                game().app.events.emit('game:pickupNearest');
                return game().world.snapshot();
            },
            'game.interact': () => {
                game().app.events.emit('game:interact');
                return game().world.snapshot();
            },
            'game.equip': (args) => {
                const a = parseArgs(args);
                game().app.events.emit('game:equip', { itemId: a.itemId });
                return game().world.snapshot();
            },
            'game.repairItem': (args) => {
                const a = parseArgs(args);
                game().app.events.emit('game:repairItem', { itemId: a.itemId });
                const p = game().app.store.get().profile;
                const item = p?.equipment?.armor || null;
                const status = item ? durabilityStatus(item) : null;
                return {
                    ok: status && status.current >= status.max ? 1 : 0,
                    current: status ? status.current : 0,
                    max: status ? status.max : 0,
                    gold: p?.gold || 0,
                };
            },
            'game.repairAll': () => {
                game().app.events.emit('game:repairAll');
                const p = game().app.store.get().profile;
                const item = p?.equipment?.armor || null;
                const status = item ? durabilityStatus(item) : null;
                return {
                    ok: status && status.current >= status.max ? 1 : 0,
                    current: status ? status.current : 0,
                    max: status ? status.max : 0,
                    gold: p?.gold || 0,
                };
            },
            'game.usePotion': (args) => {
                const a = parseArgs(args);
                game().app.events.emit('game:usePotion', { kind: a.kind || 'hp' });
                return game().world.snapshot();
            },
            'game.enterDungeon': (args) => {
                const a = parseArgs(args);
                game().app.events.emit('game:enterDungeon', { depth: Number(a.depth) || 1 });
                return game().world.snapshot();
            },
            'game.setDepth': (args) => {
                const a = parseArgs(args);
                game().app.events.emit('game:setDepth', { depth: Number(a.depth) || 1 });
                return game().world.snapshot();
            },
            'game.buyPaid': async (args) => {
                const a = parseArgs(args);
                await game().world.buyPaid(a.code);
                return game().world.snapshot();
            },
            'game.exchangePaid': async (args) => {
                const a = parseArgs(args);
                await game().world.exchangePaid(a.code);
                return game().world.snapshot();
            },
            'game.recoverPaid': async () => {
                await game().world.recoverPaid();
                return game().world.snapshot();
            },
            'game.refreshPaid': async () => {
                await game().world.refreshPaidWallet();
                return game().world.snapshot();
            },
        },
        events: [
            'game.basicattack',
            'game.started',
            'game.runstarted',
            'game.kill',
            'game.loot',
            'game.levelup',
            'game.death',
            'game.bossdead',
            'game.floor',
            'game.equip',
            'game.skill',
            'game.skillupgraded',
            'game.socket',
            'opening.firstmagic',
            'opening.firstguardian',
            'opening.firstguardianshown',
            'game.checkpointsaved',
            'game.checkpointresumed',
            'game.deathretry',
            'game.bossexclusive',
            'event.resolved',
            'challenge.submitted',
            'challenge.loaded',
            'challenge.boardopened',
        ],
        targets: {
            ...stackContract.targets,
            ...audioContract.targets,
            'app.root': '#app',
            'menu.title': '[data-ui-id="menu.title"]',
            'orientation.gate': '[data-ui-id="orientation.gate"]',
            'orientation.rotateBtn': '[data-ui-id="orientation.rotateBtn"]',
            'menu.slotGrid': '[data-ui-id="menu.slotGrid"]',
            'menu.slot.0': '[data-ui-id="menu.slot.0"]',
            'menu.slot.1': '[data-ui-id="menu.slot.1"]',
            'menu.slot.2': '[data-ui-id="menu.slot.2"]',
            'menu.slot.3': '[data-ui-id="menu.slot.3"]',
            'menu.slot.4': '[data-ui-id="menu.slot.4"]',
            'menu.slot.5': '[data-ui-id="menu.slot.5"]',
            'menu.slot.continue.0': '[data-ui-id="menu.slot.continue.0"]',
            'menu.slot.continue.1': '[data-ui-id="menu.slot.continue.1"]',
            'menu.slot.delete.0': '[data-ui-id="menu.slot.delete.0"]',
            'menu.class.hint': '[data-ui-id="menu.classHint"]',
            'menu.newBtn': '[data-ui-id="menu.newBtn"]',
            'menu.class.sorceress': '[data-ui-id="menu.classCard.sorceress"]',
            'menu.class.paladin': '[data-ui-id="menu.classCard.paladin"]',
            'menu.class.berserker': '[data-ui-id="menu.classCard.berserker"]',
            'menu.class.druid': '[data-ui-id="menu.classCard.druid"]',
            'hud.inventoryBtn': '[data-ui-id="hud.inventoryBtn"]',
            'hud.characterBtn': '[data-ui-id="hud.characterBtn"]',
            'hud.campBtn': '[data-ui-id="hud.campBtn"]',
            'hud.radar': '[data-ui-id="hud.radar"]',
            'hud.skillBar': '[data-ui-id="hud.skillBar"]',
            'hud.skill0': '[data-ui-id="hud.skill.0"]',
            'hud.skillupgrade0': '[data-ui-id="hud.skillUpgrade.0"]',
            'hud.skillupgrade1': '[data-ui-id="hud.skillUpgrade.1"]',
            'hud.skillupgrade2': '[data-ui-id="hud.skillUpgrade.2"]',
            'hud.skillupgrade3': '[data-ui-id="hud.skillUpgrade.3"]',
            'controls.skill0': '[data-ui-id="controls.skill.0"]',
            'controls.skill1': '[data-ui-id="controls.skill.1"]',
            'controls.skill2': '[data-ui-id="controls.skill.2"]',
            'controls.skill3': '[data-ui-id="controls.skill.3"]',
            'controls.skillupgrade0': '[data-ui-id="controls.skillUpgrade.0"]',
            'controls.skillupgrade1': '[data-ui-id="controls.skillUpgrade.1"]',
            'controls.skillupgrade2': '[data-ui-id="controls.skillUpgrade.2"]',
            'controls.skillupgrade3': '[data-ui-id="controls.skillUpgrade.3"]',
            'controls.lifeBar': '[data-ui-id="controls.lifeBar"]',
            'controls.manaBar': '[data-ui-id="controls.manaBar"]',
            'controls.pickupBtn': '[data-ui-id="controls.pickupBtn"]',
            'skill.aimOverlay': '#de-skill-drag',
            'hud.killText': '[data-ui-id="hud.killText"]',
            'inventory.panel': '[data-ui-id="panel.inventory"]',
            'inventory.grid': '[data-ui-id="inventory.grid"]',
            'inventory.detail': '[data-ui-id="inventory.detail"]',
            'inventory.scroll': '[data-ui-id="inventory.scroll"]',
            'stash.scroll': '[data-ui-id="stash.scroll"]',
            'stash.grid': '[data-ui-id="stash.grid"]',
            'inventory.equip.boots': '[data-ui-id="inventory.equip.boots"]',
            'inventory.equip.armor': '[data-ui-id="inventory.equip.armor"]',
            'inventory.repairItem': '[data-ui-id="inventory.repairItem"]',
            'camp.tab.merchant': '[data-ui-id="camp.tab.merchant"]',
            'camp.repairAll': '[data-ui-id="camp.repairAll"]',
            'inventory.socketMenu': '[data-ui-id="inventory.socketMenu"]',
            'inventory.socket.0': '[data-ui-id="inventory.socket.0"]',
            'camp.panel': '[data-ui-id="panel.camp"]',
            'camp.inventoryBtn': '[data-ui-id="camp.inventoryBtn"]',
            'camp.craftBtn': '[data-ui-id="camp.craftBtn"]',
            'camp.tab.ember': '[data-ui-id="camp.tab.ember"]',
            'camp.tab.challenge': '[data-ui-id="camp.tab.challenge"]',
            'camp.challenge.status': '[data-ui-id="camp.challenge.status"]',
            'camp.challenge.local': '[data-ui-id="camp.challenge.local"]',
            'camp.challenge.refresh': '[data-ui-id="camp.challenge.refresh"]',
            'camp.challenge.deepest': '[data-ui-id="camp.challenge.deepest-depth"]',
            'camp.challenge.fastest': '[data-ui-id="camp.challenge.fastest-clear"]',
            'camp.challenge.blessings': '[data-ui-id="camp.challenge.blessing-count"]',
            'camp.challenge.open.deepest': '[data-ui-id="camp.challenge.open.deepest-depth"]',
            'camp.challenge.open.fastest': '[data-ui-id="camp.challenge.open.fastest-clear"]',
            'camp.challenge.open.blessings': '[data-ui-id="camp.challenge.open.blessing-count"]',
            'camp.ember.balance': '[data-ui-id="camp.ember.balance"]',
            'camp.ember.buy.60': '[data-ui-id="camp.ember.buy.ember_60"]',
            'camp.ember.exchange.blessing': '[data-ui-id="camp.ember.exchange.ember_blessing"]',
            'camp.ember.exchange.stash': '[data-ui-id="camp.ember.exchange.stash_expansion"]',
            'camp.ember.exchange.characterSlot': '[data-ui-id="camp.ember.exchange.character_slot"]',
            'camp.ember.exchangeRow.characterSlot': '[data-ui-id="camp.ember.exchangeRow.character_slot"]',
            'camp.ember.ad.count': '[data-ui-id="camp.ember.ad.count"]',
            'camp.ember.ad.watch': '[data-ui-id="camp.ember.ad.watch"]',
            'camp.ember.ad.last': '[data-ui-id="camp.ember.ad.last"]',
            'camp.ember.tab.shop': '[data-ui-id="camp.ember.tab.shop"]',
            'camp.ember.tab.service': '[data-ui-id="camp.ember.tab.service"]',
            'camp.ember.service.balance': '[data-ui-id="camp.ember.service.balance"]',
            'camp.ember.service.last': '[data-ui-id="camp.ember.service.last"]',
            'camp.ember.service.runeRandom': '[data-ui-id="camp.ember.service.runeRandom"]',
            'camp.ember.service.lowRuneSelect': '[data-ui-id="camp.ember.service.lowRuneSelect"]',
            'camp.ember.service.buyLowRune': '[data-ui-id="camp.ember.service.buyLowRune"]',
            'camp.ember.service.socketRandom0': '[data-ui-id="camp.ember.service.socket.random.0"]',
            'camp.ember.service.socketMax0': '[data-ui-id="camp.ember.service.socket.max.0"]',
            'camp.ember.service.craftSlot': '[data-ui-id="camp.ember.service.craftSlot"]',
            'camp.ember.service.craftBase': '[data-ui-id="camp.ember.service.craftBase"]',
            'camp.ember.service.craftBtn': '[data-ui-id="camp.ember.service.craftBtn"]',
            'confirm.yes': '[data-ui-id="confirm.yesBtn"]',
            'character.panel': '[data-ui-id="panel.character"]',
            'character.skillupgrade0': '[data-ui-id="character.skillUpgrade.0"]',
            'character.skillupgrade1': '[data-ui-id="character.skillUpgrade.1"]',
            'character.skillupgrade2': '[data-ui-id="character.skillUpgrade.2"]',
            'character.skillupgrade3': '[data-ui-id="character.skillUpgrade.3"]',
            'character.toMenuBtn': '[data-ui-id="character.toMenuBtn"]',
            'death.screen': '[data-ui-id="death.screen"]',
            'controls.movePad': '[data-ui-id="controls.movePad"]',
            'controls.moveStick': '[data-ui-id="controls.moveStick"]',
            'controls.aimStick': '[data-ui-id="controls.aimStick"]',
            'controls.attackOrb': '[data-ui-id="controls.aimStick"]',
        },
    };
}

export function registerProjectSelfTestContract() {
    try {
        const registered = registerPreviewSelfTestAdapter(createProjectSelfTestContract());
        let instance = null;
        try { instance = game(); } catch { instance = null; }
        if (registered && instance && !instance.combatTestEventOff) {
            instance.combatTestEventOff = instance.app.events.on('game.basicattack', (payload) =>
                emitPreviewSelfTestEvent('game.basicattack', payload));
        }
        return registered;
    }
    catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (!NON_FATAL_CONTRACT_ERRORS.has(message)) throw error;
        console.warn(`[PM-SelfTest] project contract ignored: ${message}`);
        return false;
    }
}
