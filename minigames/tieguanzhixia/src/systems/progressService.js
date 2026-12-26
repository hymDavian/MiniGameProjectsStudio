// 局外进度服务（多族框架 F2）：全局层 + 阵营层两段存档。
// - 全局层 metaGlobal：材料、军功阶、槽位强化、卡池保底、战史汇总、教程完成度（跨阵营共享）。
// - 阵营层 faction:<factionId>：出战/待命英雄、通关、天赋、圣物、战勋、本族英雄/兵种熟练、持久装备/背包、进修。
// 旧单键 campaignSave 首启自动迁入 iron-crown 阵营层，保留旧键只读备份，不删玩家数据。
import { loadJson, saveJson, registerSaveLabels } from '../core/save.js';
import { DEFAULT_FACTION_ID, getFaction, factionExists, heroIdsOf, unitIdsOf, FACTION_REGISTRY } from '../config/factions/registry.js';
import { normalizeMeta } from '../config/campaignExpansion.js';
import { ensureMetaContainers, touchWeeklyWeek } from './metaContainers.js';

const GLOBAL_KEY = 'metaGlobal';
const FACTION_KEY_PREFIX = 'faction:';
const LEGACY_KEY = 'campaignSave';
const LEGACY_BACKUP_KEY = 'campaignBackup';
// 这些字段属于全局层；阵营层存档只保留本族数据，避免两处副本互相覆盖。
const GLOBAL_META_KEYS = ['materials', 'rank', 'slotUpgrades', 'gacha', 'collection'];

function factionKey(factionId) { return FACTION_KEY_PREFIX + factionId; }
function resolveFactionId(factionId) { return factionExists(factionId) ? factionId : DEFAULT_FACTION_ID; }

function factionConfig(factionId) {
    const faction = getFaction(resolveFactionId(factionId));
    return faction ? faction.config || {} : {};
}

function metaWhitelist(factionId) {
    const config = factionConfig(factionId);
    const chapters = config.campaign && Array.isArray(config.campaign.chapters) ? config.campaign.chapters : [];
    return {
        heroIds: heroIdsOf(factionId),
        unitIds: unitIdsOf(factionId, { includeWorker: true }),
        levelIds: chapters.map(level => level.id),
    };
}

function defaultHeroId(factionId) {
    const heroes = (factionConfig(factionId).heroes) || {};
    const ids = Object.keys(heroes);
    return ids.find(id => !heroes[id].gacha) || ids[0] || '';
}

function stripGlobalMeta(meta) {
    const out = Object.assign({}, meta);
    GLOBAL_META_KEYS.forEach(key => { delete out[key]; });
    return out;
}

// —— 全局层结构 ——
function createGlobalMeta() {
    return {
        version: 3,
        selectedFaction: DEFAULT_FACTION_ID,
        materials: 0,
        rank: 0,
        slotUpgrades: { weapon: 0, armor: 0, trinket: 0 },
        gacha: { pity: 0, total: 0, history: [], ops: [] },
        collection: { version: 1, title: '', owned: [], totals: {}, levels: {}, history: [] },
        tutorialDone: false,
    };
}

function sanitizeGlobal(raw) {
    const g = createGlobalMeta();
    if (!raw || typeof raw !== 'object') return g;
    g.selectedFaction = factionExists(raw.selectedFaction) ? raw.selectedFaction : DEFAULT_FACTION_ID;
    g.materials = Math.max(0, Math.floor(Number(raw.materials) || 0));
    g.rank = Math.max(0, Math.min(100000, Math.floor(Number(raw.rank) || 0)));
    const slots = raw.slotUpgrades && typeof raw.slotUpgrades === 'object' ? raw.slotUpgrades : {};
    ['weapon', 'armor', 'trinket'].forEach(s => { g.slotUpgrades[s] = Math.max(0, Math.floor(Number(slots[s]) || 0)); });
    // 全局卡池/战史同样走 normalizeMeta 的白名单与长度清洗，避免云端/旧档脏对象整块写回。
    const normalized = normalizeMeta(raw);
    g.gacha = normalized.gacha;
    g.collection = normalized.collection;
    g.tutorialDone = raw.tutorialDone === true;
    ensureMetaContainers(g);
    if (raw.codex && typeof raw.codex === 'object') {
        g.codex = ensureMetaContainers({ codex: raw.codex }).codex;
    }
    if (raw.weekly && typeof raw.weekly === 'object') {
        g.weekly = Object.assign({}, ensureMetaContainers({}).weekly, raw.weekly);
    }
    touchWeeklyWeek(g);
    return g;
}

// —— 阵营层结构 ——
function createFactionProgress(factionId) {
    const id = resolveFactionId(factionId);
    const meta = stripGlobalMeta(normalizeMeta(null, metaWhitelist(id)));
    return {
        version: 3,
        factionId: id,
        hero: defaultHeroId(id),
        standby: '',
        officerRole: 'guard',
        medals: 0,
        cleared: [],
        unlocked: 1,
        talents: [],
        relics: [],
        threat: 0,
        runs: 0,
        bestTime: 0,
        lastLevel: 1,
        meta,
    };
}

/** 按阵营白名单过滤熟练/招募/进修/持久装备背包，旧档里不属于本族的 id 不写入阵营层。 */
function sanitizeFaction(factionId, raw) {
    const id = resolveFactionId(factionId);
    const save = createFactionProgress(id);
    if (!raw || typeof raw !== 'object') return save;
    const heroIds = heroIdsOf(id);
    const unitIds = unitIdsOf(id, { includeWorker: true });
    const config = factionConfig(id);
    const chapters = config.campaign && Array.isArray(config.campaign.chapters) ? config.campaign.chapters : [];
    const levelIds = new Set(chapters.map(level => level.id));
    const maxLevel = Math.max(1, chapters.length);
    const talentIds = new Set();
    (Array.isArray(config.talents) ? config.talents : []).forEach(line => { (line.nodes || []).forEach(node => { if (node && node.id) talentIds.add(node.id); }); });
    const relicIds = new Set((Array.isArray(config.relics) ? config.relics : []).map(relic => relic && relic.id).filter(Boolean));

    save.medals = Math.max(0, Math.floor(Number(raw.medals) || 0));
    save.cleared = Array.isArray(raw.cleared)
        ? raw.cleared.filter((levelId, index, list) => Number.isInteger(levelId) && levelId >= 1 && (!levelIds.size || levelIds.has(levelId)) && list.indexOf(levelId) === index)
        : [];
    save.unlocked = Number.isFinite(raw.unlocked) ? Math.max(1, Math.min(maxLevel, Math.floor(raw.unlocked))) : 1;
    save.talents = Array.isArray(raw.talents)
        ? raw.talents.filter((nodeId, index, list) => typeof nodeId === 'string' && (!talentIds.size || talentIds.has(nodeId)) && list.indexOf(nodeId) === index)
        : [];
    save.relics = Array.isArray(raw.relics)
        ? raw.relics.filter((relicId, index, list) => typeof relicId === 'string' && (!relicIds.size || relicIds.has(relicId)) && list.indexOf(relicId) === index).slice(0, 2)
        : [];
    save.threat = Math.max(0, Math.floor(Number(raw.threat) || 0));
    save.runs = Math.max(0, Math.floor(Number(raw.runs) || 0));
    save.bestTime = Math.max(0, Number(raw.bestTime) || 0);
    save.lastLevel = Number.isFinite(raw.lastLevel) ? Math.max(1, Math.min(maxLevel, Math.floor(raw.lastLevel))) : 1;
    if (typeof raw.hero === 'string' && heroIds.includes(raw.hero)) save.hero = raw.hero;
    if (typeof raw.standby === 'string' && heroIds.includes(raw.standby)) save.standby = raw.standby;
    save.officerRole = raw.officerRole === 'mobile' ? 'mobile' : 'guard';

    // meta：以阵营白名单重建英雄/兵种熟练与招募，其余字段（装备背包/进修/战史等）沿用 normalizeMeta 清洗。
    const meta = normalizeMeta(raw.meta, metaWhitelist(id));
    const heroMastery = {}, studies = {};
    heroIds.forEach(heroId => {
        heroMastery[heroId] = Math.max(0, Math.min(10, Math.floor(Number(meta.heroMastery[heroId]) || 0)));
        const src = (meta.studies && meta.studies[heroId]) || {};
        studies[heroId] = {};
        ['power', 'vitality', 'command'].forEach(key => { studies[heroId][key] = Math.max(0, Math.min(2, Math.floor(Number(src[key]) || 0))); });
    });
    const unitMastery = {};
    unitIds.forEach(unitId => { unitMastery[unitId] = Math.max(0, Math.min(100, Math.floor(Number(meta.unitMastery[unitId]) || 0))); });
    meta.heroMastery = heroMastery;
    meta.unitMastery = unitMastery;
    meta.studies = studies;
    meta.recruited = Array.isArray(meta.recruited) ? meta.recruited.filter((heroId, index, list) => heroIds.includes(heroId) && list.indexOf(heroId) === index) : [];
    save.meta = stripGlobalMeta(meta);
    return save;
}

// —— 读取/写入 ——
let globalCache = null;
const factionCache = new Map();

export function loadGlobalMeta() {
    if (globalCache) return globalCache;
    globalCache = sanitizeGlobal(loadJson(GLOBAL_KEY, null));
    registerSaveLabels({
        [GLOBAL_KEY + '.materials']: '强化材料',
        [GLOBAL_KEY + '.rank']: '军功阶',
        [GLOBAL_KEY + '.slotUpgrades']: '槽位强化',
        [GLOBAL_KEY + '.collection']: '战史称号',
    });
    return globalCache;
}

export function saveGlobalMeta(meta) {
    globalCache = sanitizeGlobal(meta);
    saveJson(GLOBAL_KEY, globalCache);
    return globalCache;
}

export function loadFactionProgress(factionId) {
    const id = resolveFactionId(factionId);
    if (factionCache.has(id)) return factionCache.get(id);
    let data = loadJson(factionKey(id), null);
    if (!data) {
        // 旧档迁移：仅默认阵营首次读取时，把旧 campaignSave 整体迁入阵营层。
        if (id === DEFAULT_FACTION_ID) data = migrateLegacyIfNeeded();
    }
    const progress = sanitizeFaction(id, data);
    factionCache.set(id, progress);
    return progress;
}

export function saveFactionProgress(factionId, progress) {
    const id = resolveFactionId(factionId);
    const sanitized = sanitizeFaction(id, progress);
    factionCache.set(id, sanitized);
    saveJson(factionKey(id), sanitized);
    return sanitized;
}

/** 合并视图：全局层 + 指定阵营层，供现有系统按 progress.xxx 读取（过渡兼容）。 */
export function getFactionProgress(factionId) {
    const id = resolveFactionId(factionId);
    // 先读阵营层：旧档迁移可能在此写入全局层，随后再取全局层才能拿到迁移后的值。
    const faction = loadFactionProgress(id);
    const global = loadGlobalMeta();
    // 把全局层的材料/军功阶/槽位/卡池挂到合并视图上，沿用现有 progress.meta 读法。
    const meta = Object.assign({}, faction.meta, {
        materials: global.materials,
        rank: global.rank,
        slotUpgrades: global.slotUpgrades,
        gacha: global.gacha,
        collection: global.collection,
    });
    return Object.assign({}, faction, { meta, global, factionId: id, tutorialDone: global.tutorialDone });
}

/** 切换当前选用阵营，写入全局层。未知 id 不落盘、不回退成脏值。 */
export function switchFaction(factionId) {
    const global = loadGlobalMeta();
    global.selectedFaction = resolveFactionId(factionId);
    saveGlobalMeta(global);
    return global.selectedFaction;
}

export function selectedFactionId() {
    return loadGlobalMeta().selectedFaction;
}

/** 清空某阵营进度（谨慎，二次确认由界面负责）。 */
export function resetFaction(factionId) {
    const id = resolveFactionId(factionId);
    const fresh = createFactionProgress(id);
    factionCache.set(id, fresh);
    saveJson(factionKey(id), fresh);
    return fresh;
}

/** 云端恢复回写后重置缓存。 */
export function reloadProgress() {
    globalCache = null;
    factionCache.clear();
}

// —— 旧档迁移 ——
function migrateLegacyIfNeeded() {
    const legacy = loadJson(LEGACY_KEY, null);
    if (!legacy || typeof legacy !== 'object') return null;
    // 旧 meta 里的全局字段（材料/军功阶/槽位/卡池/战史）抽到全局层，阵营层只留本族进度。
    const oldMeta = legacy.meta && typeof legacy.meta === 'object' ? legacy.meta : {};
    // 只有全局层不存在时才从旧档生成，防止重复迁移把之后赚到的材料/军阶/卡池覆盖回旧值。
    if (!loadJson(GLOBAL_KEY, null)) {
        const globalRaw = Object.assign({}, oldMeta, { tutorialDone: legacy.tutorialDone === true, selectedFaction: DEFAULT_FACTION_ID });
        delete globalRaw.heroMastery; delete globalRaw.unitMastery; delete globalRaw.studies; delete globalRaw.recruited;
        delete globalRaw.blueprints; delete globalRaw.threatBest; delete globalRaw.highestThreat; delete globalRaw.debrief;
        delete globalRaw.recentRuns; delete globalRaw.respecOperations;
        const global = sanitizeGlobal(globalRaw);
        saveJson(GLOBAL_KEY, global);
        globalCache = global;
    }
    // 旧存档另存一份只读备份；不删旧键，避免迁移异常时丢玩家数据。
    if (!loadJson(LEGACY_BACKUP_KEY, null)) saveJson(LEGACY_BACKUP_KEY, legacy);
    // 立刻把清洗后的阵营层落盘：否则下次启动还会判定“未迁移”，重复从旧档生成全局层。
    const migrated = sanitizeFaction(DEFAULT_FACTION_ID, legacy);
    saveJson(factionKey(DEFAULT_FACTION_ID), migrated);
    return migrated;
}

/** 列出本地已存在的存档键（供云存档动态打包）：全局层 + 已有进度的阵营层。 */
export function listSavedKeys() {
    const factionIds = FACTION_REGISTRY.map(f => f.id).filter(id => loadJson(factionKey(id), null) !== null);
    return [GLOBAL_KEY, ...factionIds.map(factionKey)];
}

/** 列出所有可能存在的永久进度键（按已注册阵营枚举，不依赖本地是否已有该键）。 */
export function listKnownProgressKeys() {
    return [GLOBAL_KEY, ...FACTION_REGISTRY.map(f => factionKey(f.id))];
}
