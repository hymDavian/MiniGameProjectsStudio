// 阵营 UI 数据适配层（多族框架 F3/F4 界面侧）。
// 目的：界面不再直接 import 铁冠人族的 LEVELS / TALENT_TREE / RELICS / TECH_LINES 等表；
// 一律按当前 progress.factionId 从注册表 faction.config 取本族数据。公共规则（市场、分点守备等）
// 仍从 config/campaign.js 读取，不按阵营拆分。
//
// 约定：
// - 当前阵营以 progress.factionId 为准；无效值回退注册表默认阵营，不把脏 id 带到界面。
// - 本族缺少某张表时返回空表（界面显示空态），绝不静默回退成人族数据。
// - 新族接入只需按 16 号清单在 faction.config 里填好这些字段，无需改界面。
import { DEFAULT_FACTION_ID, getFaction, listFactions, factionExists } from '../../config/factions/registry.js';
import { loadFactionProgress } from '../../systems/progressService.js';

/** 注册表默认阵营 id；若默认族不可用则取第一个可玩未锁定阵营。 */
export function defaultFactionId() {
    const selectable = listFactions().find(f => isFactionUnlockMet(f));
    if (selectable) return selectable.id;
    const fallback = getFaction(DEFAULT_FACTION_ID);
    return fallback ? fallback.id : DEFAULT_FACTION_ID;
}

/** 阵营注册表 unlock 条件是否满足（读前置阵营的阵营层 cleared，不依赖静态 locked）。 */
export function isFactionUnlockMet(faction) {
    if (!faction || faction.playable === false) return false;
    if (!faction.locked) return true;
    const unlock = faction.unlock && typeof faction.unlock === 'object' ? faction.unlock : {};
    if (unlock.type === 'default') return true;
    if (unlock.type === 'campaign-clear') {
        const prereqId = unlock.faction;
        if (!factionExists(prereqId)) return false;
        const need = Math.floor(Number(unlock.level) || 0);
        if (need < 1) return false;
        const prereq = loadFactionProgress(prereqId);
        return Array.isArray(prereq.cleared) && prereq.cleared.indexOf(need) !== -1;
    }
    return false;
}

/**
 * 取当前阵营定义。source 可以是 progress 视图、app 对象、阵营 id 或空值。
 * registry 的 getFaction 对未知 id 会回退默认族，所以这里按 def.id 反查，避免把未知 id 当有效。
 */
export function factionDef(source) {
    const raw = typeof source === 'string'
        ? source
        : source && (source.factionId || (source.progress && source.progress.factionId));
    const def = getFaction(raw);
    if (def && def.id) return def;
    return getFaction(defaultFactionId());
}

/** 当前生效的阵营 id（始终是注册表里真实存在的 id）。 */
export function activeFactionId(source) {
    const def = factionDef(source);
    return def ? def.id : DEFAULT_FACTION_ID;
}

/** 该阵营当前是否可选择/进入：存在、可玩、解锁条件已满足。 */
export function isFactionSelectable(factionId) {
    if (typeof factionId !== 'string' || !factionId) return false;
    const def = getFaction(factionId);
    return Boolean(def && def.id === factionId && isFactionUnlockMet(def));
}

/** 主菜单阵营条数据（按 order 排序的完整注册表，包含未解锁项）。 */
export function factionList() {
    return listFactions();
}

/** 锁定阵营的解锁条件文案，供阵营卡片显示；未锁定返回空串。 */
export function factionLockLabel(faction) {
    if (!faction || faction.playable === false) return '暂未开放';
    if (!faction.locked || isFactionUnlockMet(faction)) return '';
    const unlock = faction.unlock && typeof faction.unlock === 'object' ? faction.unlock : {};
    if (unlock.type === 'campaign-clear') {
        const target = getFaction(unlock.faction);
        const name = target && target.id === unlock.faction ? (target.name || target.id) : '';
        return '通关' + (name ? name + ' ' : '') + (unlock.level ? '第 ' + unlock.level + ' 关' : '战役') + '后解锁';
    }
    if (unlock.type === 'gacha') return '卡池招募后解锁';
    if (unlock.type === 'default') return '完成前置内容后解锁';
    return '暂未解锁';
}

// 兵种配比档位的通用四档（停/低/中/高）。这是全阵营共用的交互档位，不是铁冠专属数据。
const DEFAULT_MIX_LEVELS = Object.freeze([
    Object.freeze({ level: 0, label: '停', weight: 0 }),
    Object.freeze({ level: 1, label: '低', weight: 1 }),
    Object.freeze({ level: 2, label: '中', weight: 2 }),
    Object.freeze({ level: 3, label: '高', weight: 3 }),
]);

/**
 * 当前阵营的内容表视图。缺表返回空表而不是铁冠数据。
 * 字段与 faction.config 的约定见 docs/design/14 §2.2、16 §一。
 * 两个可由兵种表推导的字段做最小兜底（不算铁冠数据）：
 * - mixKinds 缺省：按 config.units 顺序派生非工人兵种，带 unlock 时从本族科技/建筑表取显示名；
 * - mixLevels 缺省：通用 停/低/中/高 四档。
 * 其余内容表缺失时保持空表，由界面显示空态，避免新族误显示铁冠关卡/天赋/科技。
 */
export function factionContent(source) {
    const def = factionDef(source);
    const config = (def && def.config) || {};
    const asArray = value => (Array.isArray(value) ? value : []);
    const asObject = value => (value && typeof value === 'object' && !Array.isArray(value) ? value : {});
    const tech = asObject(config.tech);
    const buildings = asObject(config.buildings);
    const units = asObject(config.units);
    const techLines = asArray(tech.lines);
    const settlement = asObject(buildings.settlement);
    const unlockName = unlockId => {
        for (const line of techLines) {
            const node = (line.nodes || []).find(item => item.id === unlockId);
            if (node) return node.name || unlockId;
        }
        const building = settlement[unlockId];
        return (building && building.name) || unlockId;
    };
    const declaredMixKinds = asArray(config.mixKinds);
    const mixSource = declaredMixKinds.length ? declaredMixKinds : Object.keys(units).filter(id => id !== 'worker').map(id => ({
        id, name: (units[id] && units[id].name) || id,
    }));
    const mixKinds = mixSource.map(kind => {
        const unit = units[kind.id] || {};
        const out = Object.assign({}, kind, { name: kind.name || unit.name || kind.id });
        const unlock = out.unlock || unit.unlock;
        if (unlock) {
            out.unlock = unlock;
            out.unlockLabel = out.unlockLabel || unlockName(unlock);
        }
        return out;
    });
    const declaredMixLevels = asArray(config.mixLevels);
    const mixLevels = declaredMixLevels.length ? declaredMixLevels : DEFAULT_MIX_LEVELS.map(item => Object.assign({}, item));
    return {
        factionId: def ? def.id : '',
        name: (def && def.name) || '',
        title: (def && def.title) || '',
        levels: asArray(config.campaign && config.campaign.chapters),
        talents: asArray(config.talents),
        relics: asArray(config.relics),
        techLines,
        keepUpgrades: asArray(tech.keepUpgrades),
        settlement,
        mixKinds,
        mixLevels,
        plans: asArray(config.developPlans),
    };
}

/**
 * 原地同步进度视图：保留目标对象引用（系统/界面可能已缓存），把内容替换为最新视图。
 * 用于切阵营、云存档恢复、重置/导入进度后，避免 app.progress 与系统持有的旧对象分叉。
 */
export function syncProgressInPlace(target, source) {
    if (!target || typeof target !== 'object' || !source || typeof source !== 'object' || target === source) return target;
    Object.keys(target).forEach(key => { if (!Object.prototype.hasOwnProperty.call(source, key)) delete target[key]; });
    Object.assign(target, source);
    return target;
}
