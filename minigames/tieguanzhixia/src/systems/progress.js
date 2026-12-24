// 局外进度兼容层（多族框架 F2）。
// 存档已拆到 progressService（全局层 + 阵营层）。本文件保留现有系统/界面的导入签名，
// 内部按当前选用阵营读写阵营层；新代码请直接用 progressService。
import { RANK_RULES, SMELT_RULES, rankCost } from '../config/campaignExpansion.js';
import { DEFAULT_FACTION_ID, resolveHero, heroIdsOf, getFaction, factionExists } from '../config/factions/registry.js';
import {
    getFactionProgress, saveFactionProgress, loadGlobalMeta, saveGlobalMeta,
    resetFaction, reloadProgress, selectedFactionId, switchFaction,
} from './progressService.js';

// 全局层字段：挂在 meta 上供现有系统读取，但只写 metaGlobal，不写进阵营层。
const GLOBAL_META_KEYS = ['materials', 'rank', 'slotUpgrades', 'gacha', 'collection'];

function factionIdOf(context) {
    if (typeof context === 'string' && context) return context;
    return (context && context.factionId) || selectedFactionId() || DEFAULT_FACTION_ID;
}

/** 当前阵营的进度上下文配置；新阵营只要按 registry 注册即可自动生效。 */
function configOf(context) {
    const faction = getFaction(factionIdOf(context));
    return faction ? faction.config : null;
}

function levelsOf(context) {
    const config = configOf(context);
    const chapters = config && config.campaign && config.campaign.chapters;
    return Array.isArray(chapters) ? chapters : [];
}

function talentsOf(context) {
    const config = configOf(context);
    return Array.isArray(config && config.talents) ? config.talents : [];
}

function relicsOf(context) {
    const config = configOf(context);
    return Array.isArray(config && config.relics) ? config.relics : [];
}

function collectEffects(target, effects) {
    (effects || []).forEach(effect => {
        if (!effect || typeof effect.key !== 'string') return;
        target[effect.key] = (target[effect.key] || 0) + effect.value;
    });
}

/** 当前进度视图（全局层 + 当前阵营层合并）。过渡阶段供现有系统按 progress.xxx 读取。 */
export function getSharedProgress() {
    return getFactionProgress(selectedFactionId());
}

export function loadProgress() {
    return getFactionProgress(selectedFactionId());
}

/** 保存：阵营层字段写回阵营档，全局字段（材料/军功阶/槽位/卡池/战史）写回全局档。 */
export function saveProgress(progress) {
    const source = progress && typeof progress === 'object' ? progress : {};
    const factionId = source.factionId || selectedFactionId();
    const meta = source.meta && typeof source.meta === 'object' ? source.meta : {};
    // 合并视图把全局字段挂在 meta 上（materials/rank/slotUpgrades/gacha/collection）。
    // 这里按 meta 读取并写回 metaGlobal，避免此前只读顶层字段导致材料/军阶修改丢失。
    const { global: _g, ...factionData } = source;
    const factionMeta = {};
    Object.keys(meta).forEach(key => { if (GLOBAL_META_KEYS.indexOf(key) === -1) factionMeta[key] = meta[key]; });
    const factionPayload = Object.assign({}, factionData, { meta: factionMeta });
    saveFactionProgress(factionId, factionPayload);

    let globalChanged = false;
    const g = loadGlobalMeta();
    const pick = key => (meta[key] !== undefined ? meta[key] : source[key]);
    GLOBAL_META_KEYS.forEach(key => {
        const value = pick(key);
        if (value === undefined) return;
        if (key === 'materials') g.materials = Math.max(0, Math.floor(Number(value) || 0));
        else if (key === 'rank') g.rank = Math.max(0, Math.min(100000, Math.floor(Number(value) || 0)));
        else if (value && typeof value === 'object') g[key] = value;
        else return;
        globalChanged = true;
    });
    if (source.tutorialDone !== undefined) {
        g.tutorialDone = source.tutorialDone === true;
        globalChanged = true;
    }
    if (globalChanged) saveGlobalMeta(g);
    return progress;
}

/** 云端恢复回写后重置缓存并重新读取。 */
export function reloadSharedProgress() {
    reloadProgress();
    return getSharedProgress();
}

export function heroUnlocked(progress, heroId) {
    const factionId = (progress && progress.factionId) || DEFAULT_FACTION_ID;
    const hero = resolveHero(factionId, heroId);
    if (!hero) return false;
    if (progress.meta && Array.isArray(progress.meta.recruited) && progress.meta.recruited.indexOf(heroId) !== -1) return true;
    return progress.cleared.length >= hero.unlockLevel - 1 || progress.cleared.indexOf(hero.unlockLevel) !== -1;
}

export function unlockedHeroes(progress) {
    const factionId = (progress && progress.factionId) || DEFAULT_FACTION_ID;
    return heroIdsOf(factionId).filter(id => heroUnlocked(progress, id));
}

export function unlockedRelics(progress) {
    return relicsOf(progress).filter(relic => {
        const need = Number(relic.unlockLevel) || 1;
        return progress.cleared.length >= Math.max(0, need - 1);
    });
}

/** 关卡解锁：按当前阵营关卡序列的序位要求已通关数；旧签名兼容保留。 */
export function levelUnlocked(progress, levelId) {
    const levels = levelsOf(progress);
    const level = levels.find(item => item.id === levelId);
    if (!level) return false;
    const index = levels.indexOf(level);
    return progress.cleared.length >= index;
}

export { selectedFactionId };

export function talentNode(nodeId, context) {
    for (const line of talentsOf(context)) {
        const node = (line.nodes || []).find(item => item.id === nodeId);
        if (node) return { line, node };
    }
    return null;
}

export function talentState(progress, nodeId) {
    const found = talentNode(nodeId, progress);
    if (!found) return 'missing';
    if (progress.talents.indexOf(nodeId) !== -1) return 'owned';
    if (found.node.needs && progress.talents.indexOf(found.node.needs) === -1) return 'locked';
    return progress.medals >= found.node.cost ? 'ready' : 'poor';
}

export function buyTalent(progress, nodeId) {
    const found = talentNode(nodeId, progress);
    if (!found) return { ok: false, reason: '没有这个节点' };
    if (progress.talents.indexOf(nodeId) !== -1) return { ok: false, reason: '已经点过' };
    if (found.node.needs && progress.talents.indexOf(found.node.needs) === -1) return { ok: false, reason: '需要先点前置节点' };
    if (progress.medals < found.node.cost) return { ok: false, reason: '战勋不足' };
    progress.medals -= found.node.cost;
    progress.talents.push(nodeId);
    saveProgress(progress);
    return { ok: true, node: found.node };
}

/** 天赋与圣物合并成一份可读取的加成，供对局初始化使用；均按当前阵营配置取。 */
export function progressBonus(progress, threat) {
    const bonus = {};
    const ownedTalents = Array.isArray(progress.talents) ? progress.talents : [];
    talentsOf(progress).forEach(line => {
        (line.nodes || []).forEach(node => { if (ownedTalents.indexOf(node.id) !== -1) collectEffects(bonus, [node.effect]); });
    });
    const equippedRelics = Array.isArray(progress.relics) ? progress.relics : [];
    relicsOf(progress).forEach(relic => { if (equippedRelics.indexOf(relic.id) !== -1) collectEffects(bonus, [relic.effect]); });
    const rank = Math.max(0, Math.floor(Number(progress.meta && progress.meta.rank) || 0));
    if (rank > 0) {
        const gain = rank * RANK_RULES.perRank;
        collectEffects(bonus, [{ key: 'heroAttackMul', value: gain }, { key: 'heroHealthMul', value: gain }, { key: 'unitAttackMul', value: gain }, { key: 'unitHealthMul', value: gain }]);
    }
    bonus.threat = threat || 0;
    return bonus;
}

/** 军功阶现状：界面对外读取的唯一来源。 */
export function rankState(progress) {
    const rank = Math.max(0, Math.floor(Number(progress.meta && progress.meta.rank) || 0));
    const cost = rankCost(rank);
    return { rank, cost, medals: progress.medals || 0, ready: (progress.medals || 0) >= cost, perRank: RANK_RULES.perRank };
}

/** 升一阶军功阶：扣战勋、加阶数，阶数不封顶。 */
export function buyRank(progress) {
    const state = rankState(progress);
    if (state.medals < state.cost) return { ok: false, reason: '还差 ' + (state.cost - state.medals) + ' 战勋才能升到第 ' + (state.rank + 1) + ' 阶。' };
    progress.medals -= state.cost;
    progress.meta.rank = state.rank + 1;
    saveProgress(progress);
    return { ok: true, rank: state.rank + 1, cost: state.cost };
}

/** 强化材料熔炼成战勋：mode 为 'all' 时全部熔掉，否则按给的批数（每批 10 份换 2 战勋）。 */
export function smeltMaterials(progress, mode) {
    const per = SMELT_RULES.materialPer, out = SMELT_RULES.medals;
    const materials = Math.max(0, Math.floor(Number(progress.meta.materials) || 0));
    const batches = Math.floor(materials / per);
    if (batches < 1) return { ok: false, reason: '熔炼每次要 ' + per + ' 份强化材料，当前只有 ' + materials + ' 份。' };
    const used = mode === 'all' ? batches : Math.min(batches, Math.max(1, Math.floor(Number(mode) || 1)));
    progress.meta.materials -= used * per;
    const gained = used * out;
    progress.medals = (progress.medals || 0) + gained;
    saveProgress(progress);
    return { ok: true, used: used * per, batches, gained };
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
    const levels = levelsOf(progress);
    const levelCount = levels.length;
    if (id < levelCount) progress.unlocked = Math.max(progress.unlocked, id + 1);
    progress.runs += 1;
    progress.lastLevel = Math.max(1, Math.min(levelCount || 1, id + 1));
    progress.bestTime = progress.bestTime > 0 ? Math.min(progress.bestTime, seconds) : seconds;
    const allCleared = levelCount > 0 && levels.every(level => progress.cleared.indexOf(level.id) !== -1);
    if (allCleared) progress.meta.highestThreat = Math.max(progress.meta.highestThreat || 0, 1);
    saveProgress(progress);
    return { first, allCleared, medalsAwarded: first ? medals : 0 };
}

export function resetProgress() {
    const factionId = selectedFactionId();
    const fresh = resetFaction(factionId);
    return getFactionProgress(factionId);
}

/** 导入备份：按备份所属阵营（旧备份落到当前阵营）清洗后写回，并恢复备份里的全局成长字段。 */
export function importProgressBackup(raw) {
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.cleared) || !Number.isFinite(raw.unlocked) || !Number.isFinite(raw.medals) || (raw.version !== 1 && raw.version !== 2 && raw.version !== 3)) {
        return { ok: false, reason: '备份格式不正确，原进度未改动。' };
    }
    const targetFaction = raw.factionId === undefined ? selectedFactionId() : raw.factionId;
    if (!factionExists(targetFaction)) {
        return { ok: false, reason: '备份所属阵营不存在，原进度未改动。' };
    }
    const previousFaction = selectedFactionId();
    // 走 saveProgress 统一路由：阵营层落 faction:<id>，材料/军功/卡池/战史落 metaGlobal。
    saveProgress(Object.assign({}, raw, { factionId: targetFaction }));
    if (targetFaction !== previousFaction) switchFaction(targetFaction);
    reloadProgress();
    return { ok: true, factionId: targetFaction, factionChanged: targetFaction !== previousFaction };
}
