/**
 * 40 级后副属性加点：从 41 级起每升一级获得 1 点副属性点（不再发放技能点）。
 *
 * 规则：
 * - 技能点总池封顶到 subAttrStartLevel（默认 40 级，刚好点满四技能 4×10）。
 * - 副属性总池 = max(0, level - subAttrStartLevel) × subAttrPointsPerLevel。
 * - 只保存已分配点数 profile.subAttributes[key]，剩余点数由等级推导，避免双计数漂移。
 * - 洗点只收余烬币：兑换 code 固定为 subattr_respec，价格读目录，不写死在业务层。
 */
import { TUNING } from '../config/tuning.js';
import { clamp } from './data/core.js';

export const SUB_ATTR_RESPEC_CODE = 'subattr_respec';
export const SUB_ATTR_RESPEC_FALLBACK_COST = 50;

/**
 * 最终上线的 10 项副属性（用户拍板）。
 * 每点数值与上限以 TUNING.subAttr 为准（game.json 可调，缺失回退这里的默认值）。
 * 全部按「百分比点」累加到对应派生属性，沿用 deriveStats 既有上限。
 */
const DEFAULT_DEFS = [
    { id: 'vitality', name: '体魄', group: '生存', stat: 'lifePercent', perPoint: 2, maxPoints: 10, desc: '最大生命' },
    { id: 'spirit', name: '灵泉', group: '生存', stat: 'manaPercent', perPoint: 3, maxPoints: 10, desc: '最大法力' },
    { id: 'iron_skin', name: '铁壁', group: '生存', stat: 'defensePercent', perPoint: 2.5, maxPoints: 10, desc: '防御' },
    { id: 'resilience', name: '抗性', group: '生存', stat: 'allRes', perPoint: 1, maxPoints: 10, desc: '全元素抗性' },
    { id: 'breath', name: '气息', group: '生存', stat: 'sprintStaminaLifeRatioBonus', perPoint: 2, maxPoints: 5, desc: '跑动体力上限（按最大生命百分比）' },
    { id: 'brutality', name: '重击', group: '进攻', stat: 'critDamage', perPoint: 4, maxPoints: 10, desc: '暴击伤害' },
    { id: 'slayer', name: '猎首', group: '进攻', stat: 'bossDamage', perPoint: 2, maxPoints: 10, desc: '对首领/精英伤害' },
    { id: 'bloodthirst', name: '嗜血', group: '进攻', stat: 'lifesteal', perPoint: 0.5, maxPoints: 6, desc: '吸血' },
    { id: 'agility', name: '轻身', group: '功能', stat: 'moveSpeed', perPoint: 0.6, maxPoints: 10, desc: '移动速度' },
    { id: 'fortune', name: '寻宝', group: '功能', stat: 'magicFind', perPoint: 3, maxPoints: 10, desc: '魔法装备寻找' },
];

export const SUB_ATTRIBUTE_GROUPS = Object.freeze(['生存', '进攻', '功能']);

function tuningFor(id) {
    const raw = TUNING.subAttr?.[id];
    if (!raw || typeof raw !== 'object') return null;
    const perPoint = Number(raw.perPoint);
    const maxPoints = Number(raw.maxPoints);
    return {
        perPoint: Number.isFinite(perPoint) ? perPoint : null,
        maxPoints: Number.isFinite(maxPoints) ? Math.max(0, Math.round(maxPoints)) : null,
    };
}

export const SUB_ATTRIBUTES = Object.freeze(DEFAULT_DEFS.map((def) => {
    const tuning = tuningFor(def.id);
    return Object.freeze({
        ...def,
        perPoint: tuning?.perPoint ?? def.perPoint,
        maxPoints: tuning?.maxPoints ?? def.maxPoints,
    });
}));

export const SUB_ATTRIBUTE_BY_ID = Object.freeze(Object.fromEntries(
    SUB_ATTRIBUTES.map((def) => [def.id, def]),
));

/** 副属性起始等级：该等级及以前按技能点发放，之后改为副属性点。 */
export function subAttrStartLevel() {
    return Math.max(1, Math.round(Number(TUNING.progression.subAttrStartLevel) || 40));
}

export function subAttrPointsPerLevel() {
    const value = Number(TUNING.progression.subAttrPointsPerLevel);
    return Number.isFinite(value) ? Math.max(0, Math.round(value)) : 1;
}

/** 副属性总池：Lv40 = 0，Lv41 = 1，Lv99 = 59（默认配置）。 */
export function totalSubAttrPoints(level) {
    const lv = Math.max(0, Math.round(Number(level) || 0));
    return Math.max(0, lv - subAttrStartLevel()) * subAttrPointsPerLevel();
}

/** 已分配副属性点（按清洗后的合法值计算，避免脏档产生负剩余）。 */
export function allocatedSubAttrPoints(profile) {
    const raw = profile?.subAttributes;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return 0;
    let sum = 0;
    for (const def of SUB_ATTRIBUTES) {
        const value = Math.round(Number(raw[def.id]) || 0);
        if (Number.isFinite(value) && value > 0) sum += Math.min(value, def.maxPoints);
    }
    return sum;
}

/** 剩余可分配副属性点。 */
export function availableSubAttrPoints(profile) {
    const total = totalSubAttrPoints(profile?.level);
    return Math.max(0, total - allocatedSubAttrPoints(profile));
}

/**
 * 清洗已分配副属性：只接受白名单 key，取整、按项上限与总池封顶；非法值回退 {}。
 * 旧档缺省 / 未知 key / 负数 / 小数 / 超池都在这里兜底，不回滚已合法部分。
 */
export function sanitizeSubAttributes(raw, level) {
    const out = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    let budget = totalSubAttrPoints(level);
    if (budget <= 0) return out;
    for (const def of SUB_ATTRIBUTES) {
        if (!(def.id in raw)) continue;
        const parsed = Math.round(Number(raw[def.id]));
        if (!Number.isFinite(parsed) || parsed <= 0) continue;
        const value = Math.min(parsed, def.maxPoints, budget);
        if (value <= 0) continue;
        out[def.id] = value;
        budget -= value;
    }
    return out;
}

/** deriveStats 统一汇总用的 { stat, value } 列表。 */
export function subAttrMods(profile) {
    const mods = [];
    const clean = sanitizeSubAttributes(profile?.subAttributes, profile?.level);
    for (const def of SUB_ATTRIBUTES) {
        const points = clean[def.id] || 0;
        if (points <= 0) continue;
        mods.push({ stat: def.stat, value: points * def.perPoint });
    }
    return mods;
}

/** 尝试分配 1 点副属性。返回 { ok, reason, key, value, available }。 */
export function spendSubAttrPoint(profile, key) {
    const def = SUB_ATTRIBUTE_BY_ID[key];
    if (!def) return { ok: false, reason: '未知副属性' };
    if (!profile) return { ok: false, reason: '没有角色存档' };
    const clean = sanitizeSubAttributes(profile.subAttributes, profile.level);
    const current = clean[key] || 0;
    if (current >= def.maxPoints) {
        return { ok: false, reason: `${def.name}已满（${def.maxPoints}/${def.maxPoints}）` };
    }
    if (availableSubAttrPoints(profile) <= 0) {
        return { ok: false, reason: '没有剩余副属性点' };
    }
    profile.subAttributes = clean;
    profile.subAttributes[key] = current + 1;
    return { ok: true, key, value: current + 1, available: availableSubAttrPoints(profile) };
}

/** 全量洗点：清空已分配点数并返回返还点数（纯内存操作，扣费由调用方先完成）。 */
export function respecSubAttributes(profile) {
    const refunded = allocatedSubAttrPoints(profile);
    if (profile) profile.subAttributes = {};
    return { ok: true, refunded };
}

/** 一行可读效果文案，例如「+2% 最大生命」。 */
export function subAttrEffectText(def, points = 1) {
    if (!def) return '';
    const value = Math.round(def.perPoint * points * 10) / 10;
    return `+${Number.isInteger(value) ? value : value.toFixed(1)}% ${def.desc}`;
}
