// 局外进度：战勋、通关、天赋、圣物、英雄与威胁等级。存储沿用项目隔离的存档封装。
import { loadJson, saveJson, registerSaveLabels } from '../core/save.js';
import { TALENT_TREE, RELICS, HERO_ARCHETYPES, LEVELS, talentEffectList, relicEffectList } from '../config/campaign.js';

import { normalizeMeta, freshMeta, RANK_RULES, SMELT_RULES, rankCost } from '../config/campaignExpansion.js';
const SAVE_KEY = 'campaignSave';

function createDefault() {
    return {
        version: 2,
        standby: '', officerRole: 'guard', meta: freshMeta(),
        medals: 0,
        cleared: [],
        unlocked: 1,
        talents: [],
        relics: [],
        hero: 'guard',
        threat: 0,
        runs: 0,
        bestTime: 0,
        lastLevel: 1,
        tutorialDone: false,
    };
}

function sanitize(raw) {
    const save = createDefault();
    if (!raw || typeof raw !== 'object') return save;
    if (Array.isArray(raw.cleared)) save.cleared = raw.cleared.filter(id => Number.isFinite(id) && id >= 1 && id <= LEVELS.length);
    if (Number.isFinite(raw.medals) && raw.medals >= 0) save.medals = Math.floor(raw.medals);
    if (Number.isFinite(raw.unlocked)) save.unlocked = Math.max(1, Math.min(LEVELS.length, Math.floor(raw.unlocked)));
    if (Array.isArray(raw.talents)) save.talents = raw.talents.filter(id => typeof id === 'string');
    if (Array.isArray(raw.relics)) save.relics = raw.relics.filter(id => typeof id === 'string').slice(0, 2);
    if (typeof raw.hero === 'string' && HERO_ARCHETYPES[raw.hero]) save.hero = raw.hero;
    if (Number.isFinite(raw.threat) && raw.threat >= 0) save.threat = Math.floor(raw.threat);
    if (Number.isFinite(raw.runs) && raw.runs >= 0) save.runs = Math.floor(raw.runs);
    if (Number.isFinite(raw.bestTime) && raw.bestTime >= 0) save.bestTime = raw.bestTime;
    if (Number.isFinite(raw.lastLevel)) save.lastLevel = Math.max(1, Math.min(LEVELS.length, Math.floor(raw.lastLevel)));
    save.meta = normalizeMeta(raw.meta);
    if (typeof raw.standby === 'string' && HERO_ARCHETYPES[raw.standby]) save.standby = raw.standby;
    save.officerRole = raw.officerRole === 'mobile' ? 'mobile' : 'guard';
    save.tutorialDone = raw.tutorialDone === true;
    // 旧字段缺失时取默认值，不因版本差异清档。
    return save;
}

let shared = null;

/** 全工程共用一份进度对象，避免界面对副本做判断。 */
export function getSharedProgress() {
    if (!shared) { shared = sanitize(loadJson(SAVE_KEY, null)); registerSaveLabels({'campaignSave.medals':'战勋','campaignSave.cleared':'已通关关卡','campaignSave.hero':'出战英雄','campaignSave.standby':'待命英雄','campaignSave.meta.heroMastery':'英雄熟练','campaignSave.meta.unitMastery':'兵种熟练','campaignSave.meta.blueprints':'永久图纸','campaignSave.meta.studies':'进修','campaignSave.meta.highestThreat':'最高开放威胁','campaignSave.meta.rank':'军功阶','campaignSave.meta.materials':'锻造材料','campaignSave.meta.collection.title':'展示称号','campaignSave.meta.collection.totals':'累计免费战绩','campaignSave.meta.collection.levels':'逐关战绩','campaignSave.meta.collection.history':'近20场战史'}); }
    return shared;
}

export function loadProgress() {
    return sanitize(loadJson(SAVE_KEY, null));
}
/** 云端恢复回写本地后，重置共享进度缓存并重新读取，供云存档链路调用。 */
export function reloadSharedProgress() {
    shared = sanitize(loadJson(SAVE_KEY, null));
    return shared;
}

export function saveProgress(progress) {
    saveJson(SAVE_KEY, progress);
    return progress;
}

export function levelUnlocked(progress, id) {
    return id <= progress.unlocked || progress.cleared.indexOf(id) !== -1;
}

export function heroUnlocked(progress, heroId) {
    const hero = HERO_ARCHETYPES[heroId];
    if (!hero) return false;
    if (progress.meta && Array.isArray(progress.meta.recruited) && progress.meta.recruited.indexOf(heroId) !== -1) return true;
    return progress.cleared.length >= hero.unlockLevel - 1 || progress.cleared.indexOf(hero.unlockLevel) !== -1;
}

export function unlockedHeroes(progress) {
    return Object.keys(HERO_ARCHETYPES).filter(id => heroUnlocked(progress, id));
}

export function unlockedRelics(progress) {
    return RELICS.filter(relic => progress.cleared.length >= relic.unlockLevel - 1);
}

export function talentNode(nodeId) {
    for (const line of TALENT_TREE) {
        const node = line.nodes.find(item => item.id === nodeId);
        if (node) return { line, node };
    }
    return null;
}

export function talentState(progress, nodeId) {
    const found = talentNode(nodeId);
    if (!found) return 'missing';
    if (progress.talents.indexOf(nodeId) !== -1) return 'owned';
    if (found.node.needs && progress.talents.indexOf(found.node.needs) === -1) return 'locked';
    return progress.medals >= found.node.cost ? 'ready' : 'poor';
}

export function buyTalent(progress, nodeId) {
    const found = talentNode(nodeId);
    if (!found) return { ok: false, reason: '没有这个节点' };
    if (progress.talents.indexOf(nodeId) !== -1) return { ok: false, reason: '已经点过' };
    if (found.node.needs && progress.talents.indexOf(found.node.needs) === -1) return { ok: false, reason: '需要先点前置节点' };
    if (progress.medals < found.node.cost) return { ok: false, reason: '战勋不足' };
    progress.medals -= found.node.cost;
    progress.talents.push(nodeId);
    saveProgress(progress);
    return { ok: true, node: found.node };
}

/** 天赋与圣物合并成一份可读取的加成，供对局初始化使用。 */
export function progressBonus(progress, threat) {
    const bonus = {};
    const add = list => list.forEach(effect => {
        if (!effect || typeof effect.key !== 'string') return;
        bonus[effect.key] = (bonus[effect.key] || 0) + effect.value;
    });
    add(talentEffectList(progress.talents));
    add(relicEffectList(progress.relics));
    // 军功阶：每阶全体部队与英雄的攻击、生命各 +0.5%，与天赋、圣物同一份加成结算。
    const rank = Math.max(0, Math.floor(Number(progress.meta && progress.meta.rank) || 0));
    if (rank > 0) {
        const gain = rank * RANK_RULES.perRank;
        add([{ key: 'heroAttackMul', value: gain }, { key: 'heroHealthMul', value: gain }, { key: 'unitAttackMul', value: gain }, { key: 'unitHealthMul', value: gain }]);
    }
    bonus.threat = threat || 0;
    return bonus;
}

/** 军功阶现状：界面对外读取的唯一来源。 */
export function rankState(progress) {
    const rank = normalizeMeta(progress.meta).rank || 0;
    const cost = rankCost(rank);
    return { rank, cost, medals: progress.medals || 0, ready: (progress.medals || 0) >= cost, perRank: RANK_RULES.perRank };
}

/** 升一阶军功阶：扣战勋、加阶数，阶数不封顶。 */
export function buyRank(progress) {
    const state = rankState(progress);
    if (state.medals < state.cost) return { ok: false, reason: '还差 ' + (state.cost - state.medals) + ' 战勋才能升到第 ' + (state.rank + 1) + ' 阶。' };
    const meta = progress.meta = normalizeMeta(progress.meta);
    progress.medals -= state.cost;
    meta.rank = state.rank + 1;
    saveProgress(progress);
    return { ok: true, rank: state.rank + 1, cost: state.cost };
}

/** 锻造材料熔炼成战勋：mode 为 'all' 时全部熔掉，否则按给的批数（每批 10 份换 2 战勋）。 */
export function smeltMaterials(progress, mode) {
    const meta = progress.meta = normalizeMeta(progress.meta);
    const per = SMELT_RULES.materialPer, out = SMELT_RULES.medals;
    const batches = Math.floor(meta.materials / per);
    if (batches < 1) return { ok: false, reason: '熔炼每次要 ' + per + ' 份锻造材料，当前只有 ' + meta.materials + ' 份。' };
    const used = mode === 'all' ? batches : Math.min(batches, Math.max(1, Math.floor(Number(mode) || 1)));
    meta.materials -= used * per;
    const gained = used * out;
    progress.medals = (progress.medals || 0) + gained;
    saveProgress(progress);
    return { ok: true, used: used * per, batches: used, gained };
}

export function equipRelic(progress, relicId) {
    const available = unlockedRelics(progress).map(relic => relic.id);
    if (available.indexOf(relicId) === -1) return { ok: false, reason: '圣物尚未解锁' };
    const index = progress.relics.indexOf(relicId);
    if (index !== -1) {
        progress.relics.splice(index, 1);
    } else {
        if (progress.relics.length >= 2) return { ok: false, reason: '最多佩戴 2 件圣物' };
        progress.relics.push(relicId);
    }
    saveProgress(progress);
    return { ok: true };
}

export function selectHero(progress, heroId) {
    if (!heroUnlocked(progress, heroId)) return { ok: false, reason: '英雄尚未解锁' };
    progress.hero = heroId;
    saveProgress(progress);
    return { ok: true };
}

export function recordClear(progress, levelId, medals, seconds) {
    const id = Math.floor(Number(levelId));
    if (!Number.isFinite(id) || id < 1) return { first: false, allCleared: false, medalsAwarded: 0 };
    const first = progress.cleared.indexOf(id) === -1;
    if (first) {
        progress.cleared.push(id);
        progress.medals += medals;
    }
    if (id < LEVELS.length) progress.unlocked = Math.max(progress.unlocked, id + 1);
    progress.runs += 1;
    progress.lastLevel = Math.min(LEVELS.length, id + 1);
    progress.bestTime = progress.bestTime > 0 ? Math.min(progress.bestTime, seconds) : seconds;
    const allCleared = LEVELS.every(level => progress.cleared.indexOf(level.id) !== -1);
    if (allCleared) { progress.meta = normalizeMeta(progress.meta); progress.meta.highestThreat = Math.max(progress.meta.highestThreat, 1); }
    saveProgress(progress);
    return { first, allCleared, medalsAwarded: first ? medals : 0 };
}

export function resetProgress() {
    // 保留大厅、GameApp 与战役系统共同持有的同一对象，避免重置后仍用旧档开局。
    const progress = getSharedProgress();
    Object.keys(progress).forEach(key => { delete progress[key]; });
    Object.assign(progress, createDefault());
    saveProgress(progress);
    return progress;
}

export function importProgressBackup(raw) {
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.cleared) || !Number.isFinite(raw.unlocked) || !Number.isFinite(raw.medals) || (raw.version !== 1 && raw.version !== 2)) return {ok:false,reason:'备份格式不正确，原进度未改动。'};
    const next=sanitize(raw),current=getSharedProgress();
    if (!saveJson(SAVE_KEY,next)) return {ok:false,reason:'备份已读取，但写入失败，原进度保留。'};
    Object.keys(current).forEach(key=>delete current[key]);Object.assign(current,next);return {ok:true};
}
