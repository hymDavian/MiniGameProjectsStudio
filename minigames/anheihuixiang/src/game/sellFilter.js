/**
 * 暗黑回响 · 一键出售条件筛选
 *
 * 玩家在「一键出售」旁的「筛选」按钮打开的出售设定浮窗里自行勾选批量出售规则，两级筛选：
 *   1. 品级多选：普通 / 魔法 / 稀有 / 套装 / 暗金；
 *   2. 职业限制开关：仅出售当前职业无法使用的装备。
 *
 * 设计要点：
 *   - 配置存 profile.settings.sell，缺省对齐旧行为（仅普通 + 魔法），老存档自动补齐。
 *   - 符文 / 宝石 / 材料永不进入批量出售；符文之语、世界之石强化、教学材料的保护
 *     仍由 world 出售流程在更外层拦截，本模块只判断品级与职业匹配。
 *   - 只读判定，不改状态；写入由 world 的 toggle 方法统一处理并持久化。
 */

import { isClassIncompatible } from './itemFactory.js';

// 顺序即出售设定浮窗展示顺序。color 对齐 RARITIES 品级色。
export const SELL_RARITY_GROUPS = Object.freeze([
    { id: 'normal', name: '普通', desc: '白色与精良普通装备', color: '#d8d4c8' },
    { id: 'magic', name: '魔法', desc: '蓝色魔法装备', color: '#6f8cff' },
    { id: 'rare', name: '稀有', desc: '黄色稀有装备', color: '#f2d45c' },
    { id: 'set', name: '套装', desc: '绿色套装部件', color: '#46e08a' },
    { id: 'unique', name: '暗金', desc: '橙色暗金装备', color: '#b07a24' },
]);

const GROUP_IDS = new Set(SELL_RARITY_GROUPS.map((g) => g.id));

/** 物品品级 → 出售品级组；符文/宝石/材料返回 null（不参与批量出售）。 */
export function rarityToGroup(rarity) {
    switch (rarity) {
        case 'normal':
        case 'superior':
            return 'normal';
        case 'magic':
            return 'magic';
        case 'rare':
            return 'rare';
        case 'set':
            return 'set';
        case 'unique':
            return 'unique';
        default:
            return null;
    }
}

/** 默认配置：普通 + 魔法开启（对齐旧「白/蓝」批量出售），其余品级关闭；职业限制关闭。 */
export function defaultSellSettings() {
    const rarities = {};
    for (const g of SELL_RARITY_GROUPS) rarities[g.id] = g.id === 'normal' || g.id === 'magic';
    return { rarities, classOnly: false };
}

/**
 * 清洗存档里的出售配置：未知品级剔除，缺失品级补默认；老存档无 sell 字段时返回默认。
 */
export function sanitizeSellSettings(raw) {
    const defaults = defaultSellSettings();
    if (!raw || typeof raw !== 'object') return defaults;
    if (raw.rarities && typeof raw.rarities === 'object') {
        for (const id of GROUP_IDS) {
            if (raw.rarities[id] === true) defaults.rarities[id] = true;
            else if (raw.rarities[id] === false) defaults.rarities[id] = false;
        }
    }
    defaults.classOnly = raw.classOnly === true;
    return defaults;
}

/**
 * 该物品是否命中当前出售筛选。
 * 外层已排除教学保护 / 符文之语 / 世界之石强化；这里只做品级 + 职业匹配。
 * @param {object} item 物品
 * @param {object} cfg 清洗后的出售配置
 * @param {string} classId 当前职业
 */
export function matchesSellFilter(item, cfg, classId) {
    if (!item) return false;
    if (item.kind === 'rune' || item.kind === 'gem') return false;
    const group = rarityToGroup(item.rarity);
    if (!group || !GROUP_IDS.has(group)) return false;
    if (!cfg.rarities[group]) return false;
    // 职业限制开启时，仅出售当前职业无法使用的装备；职业可用的保留。
    if (cfg.classOnly && !isClassIncompatible(item, classId)) return false;
    return true;
}
