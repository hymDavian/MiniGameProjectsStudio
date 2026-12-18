/**
 * 暗黑回响 · 飘字分类与显示开关
 *
 * 把全游戏的伤害/资源/状态飘字归纳成若干类别，让玩家在「设置」里自行决定
 * 哪些类别显示。设计要点：
 *   - 未标注 category 的飘字一律显示（安全降级，新增飘字不会因为漏标而消失）。
 *   - 配置存在 profile.settings.floating，缺省视为开启，老存档自动补齐。
 *   - 只读判定，不改状态；写入由 world 的 toggle 事件统一处理并持久化。
 */

// 顺序即设置面板展示顺序。
export const FLOATING_CATEGORIES = Object.freeze([
    { id: 'normalDamage', name: '普通伤害', desc: '普攻、技能、召唤物与受到的普通伤害数字' },
    { id: 'dotDamage', name: '持续伤害', desc: '火焰、毒素等 DoT 聚合跳字' },
    { id: 'critDamage', name: '暴击伤害', desc: '暴击时放大的伤害数字' },
    { id: 'critMastery', name: '会心暴击', desc: '武器掌握触发的「会心爆」大字' },
    { id: 'gold', name: '金币获得', desc: '击杀、结算与拾取时的 +金币' },
    { id: 'shield', name: '护盾变化', desc: '护盾增加、抵消与破碎' },
    { id: 'healResource', name: '治疗与资源', desc: '生命、法力回复，药水拾取与生命上限提升' },
    { id: 'status', name: '状态提示', desc: '闪避、格挡、回响、技能触发等文字提示' },
]);

const CATEGORY_IDS = new Set(FLOATING_CATEGORIES.map((c) => c.id));

/** 默认配置：全部开启。 */
export function defaultFloatingSettings() {
    const out = {};
    for (const c of FLOATING_CATEGORIES) out[c.id] = true;
    return out;
}

/**
 * 清洗存档里的飘字配置：未知类别剔除，缺失类别补默认（开启）。
 * 老存档没有 floating 字段时返回一份全开配置。
 */
export function sanitizeFloatingSettings(raw) {
    const defaults = defaultFloatingSettings();
    if (!raw || typeof raw !== 'object') return defaults;
    for (const id of CATEGORY_IDS) {
        if (raw[id] === false) defaults[id] = false;
    }
    return defaults;
}

/** 该类别是否允许显示。未标注或未知类别一律显示，保证安全降级。 */
export function isFloatingEnabled(profile, category) {
    if (!category || !CATEGORY_IDS.has(category)) return true;
    const cfg = profile?.settings?.floating;
    if (!cfg || typeof cfg !== 'object') return true;
    return cfg[category] !== false;
}
