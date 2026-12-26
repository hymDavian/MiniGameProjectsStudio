/**
 * 装备机制效果注册表（阶段 B 骨架）。
 *
 * 与祝福 procs 同一口径：触发桶、内部冷却、概率 / 半径 / 元素描述集中在注册表；
 * 具体执行器由 world 层按 effectId 注册，注册表本身不持有 world 闭包，避免循环依赖。
 *
 * 触发事件：onKill / onHurt / onTick / onCast / onAttack。
 */

import { TUNING } from '../config/tuning.js';

export const ITEM_EVENTS = ['onKill', 'onHurt', 'onTick', 'onCast', 'onAttack'];

const REGISTRY = Object.create(null);
const HANDLERS = Object.create(null);

function finiteNum(value, fallback = 0) {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
}

/** 概率归一到 0–100：缺省/true 视为必触发（100），0–1 小数按比例放大。 */
function normalizeChance(value) {
    if (value === true) return 100;
    if (value === undefined || value === null) return 100;
    const n = Number(value);
    if (!Number.isFinite(n)) return 100;
    if (n >= 0 && n <= 1) return Math.round(n * 100);
    return Math.max(0, Math.min(100, Math.round(n)));
}

/**
 * 注册一个装备效果描述。
 * descriptor: { id, bucket, label, cooldownMs, chance, radius, element }
 * id 为稳定字符串 ID，旧档装备上携带的未知 ID 会被忽略，不抛错。
 * chance 为 0–100 百分比；缺省表示必触发。概率判定在分发层统一完成。
 */
export function registerItemEffect(descriptor) {
    if (!descriptor || typeof descriptor.id !== 'string' || !descriptor.id) return;
    if (!ITEM_EVENTS.includes(descriptor.bucket)) return;
    REGISTRY[descriptor.id] = {
        id: descriptor.id,
        bucket: descriptor.bucket,
        label: String(descriptor.label || ''),
        cooldownMs: Math.max(0, finiteNum(descriptor.cooldownMs, 0)),
        chance: normalizeChance(descriptor.chance),
        radius: Math.max(0, finiteNum(descriptor.radius, 0)),
        element: String(descriptor.element || ''),
    };
}

/** 注册执行器：handler(world, run, ctx, entry)。未注册执行器的描述不会产生行为。 */
export function registerItemEffectHandler(effectId, handler) {
    if (typeof effectId !== 'string' || typeof handler !== 'function') return;
    HANDLERS[effectId] = handler;
}

export function getItemEffect(id) {
    return REGISTRY[id] || null;
}

export function allItemEffects() {
    return Object.values(REGISTRY);
}

function equippedItems(profile) {
    const out = [];
    if (!profile) return out;
    const slots = Object.values(profile.equipment || {});
    const bear = Object.values(profile.bearEquipment || {});
    for (const item of [...slots, ...bear]) {
        if (item && typeof item.uniqueEffectId === 'string' && item.uniqueEffectId) out.push(item);
    }
    return out;
}

function timerKey(item, effectId) {
    return `${item.id}:${effectId}`;
}

/**
 * 收集某事件当前到期的装备效果。
 * 冷却记录挂在 run.itemEffectTimers（运行时，不持久化）。
 * 返回项：{ item, effectId, descriptor, timerKey, hasHandler }。
 */
export function collectItemEffects(run, profile, event, now = 0) {
    if (!run || !ITEM_EVENTS.includes(event)) return [];
    const out = [];
    let timers = run.itemEffectTimers;
    for (const item of equippedItems(profile)) {
        const desc = REGISTRY[item.uniqueEffectId];
        if (!desc || desc.bucket !== event) continue;
        if (!timers) timers = (run.itemEffectTimers = Object.create(null));
        const key = timerKey(item, item.uniqueEffectId);
        if (now < finiteNum(timers[key], 0)) continue;
        out.push({
            item,
            effectId: item.uniqueEffectId,
            descriptor: desc,
            timerKey: key,
            hasHandler: !!HANDLERS[item.uniqueEffectId],
        });
    }
    return out;
}

/** 触发命中后登记内部冷却，口径对齐 markBlessingProc。 */
export function markItemEffectCooldown(run, entry, now = 0) {
    if (!run || !entry?.timerKey) return;
    const timers = (run.itemEffectTimers = run.itemEffectTimers || Object.create(null));
    timers[entry.timerKey] = now + Math.max(0, finiteNum(entry.descriptor?.cooldownMs, 0));
}

// B3a 法师 / 圣骑机制暗金描述登记；概率、半径、冷却由 tuning 集中提供。
registerItemEffect({
    id: 'ember_reaper', bucket: 'onAttack', label: '烬镰杖',
    cooldownMs: TUNING.itemEffect.emberReaper.cooldownMs, element: 'fire',
});
registerItemEffect({
    id: 'chain_relic', bucket: 'onKill', label: '索魂法典',
    cooldownMs: TUNING.itemEffect.chainRelic.cooldownMs, chance: TUNING.itemEffect.chainRelic.chance,
    radius: TUNING.itemEffect.chainRelic.radius, element: 'light',
});
registerItemEffect({
    id: 'ash_veil', bucket: 'onHurt', label: '灰幕甲',
    cooldownMs: TUNING.itemEffect.ashVeil.cooldownMs, element: 'physical',
});
registerItemEffect({
    id: 'judge_circlet', bucket: 'onAttack', label: '裁断盔',
    cooldownMs: TUNING.itemEffect.judgeCirclet.cooldownMs, chance: TUNING.itemEffect.judgeCirclet.chance,
    element: 'holy',
});
registerItemEffect({
    id: 'retort_grip', bucket: 'onHurt', label: '反伤护手',
    cooldownMs: TUNING.itemEffect.retortGrip.cooldownMs, radius: TUNING.itemEffect.retortGrip.radius,
    element: 'holy',
});
registerItemEffect({
    id: 'sanctuary_signet', bucket: 'onCast', label: '圣域戒',
    cooldownMs: TUNING.itemEffect.sanctuarySignet.cooldownMs, element: 'holy',
});
registerItemEffect({
    id: 'blood_ring', bucket: 'onKill', label: '嗜血战戒',
    cooldownMs: TUNING.itemEffect.bloodRing.cooldownMs, element: 'physical',
});
registerItemEffect({
    id: 'skull_splitter', bucket: 'onAttack', label: '碎颅巨斧',
    cooldownMs: TUNING.itemEffect.skullSplitter.cooldownMs, element: 'physical',
});
registerItemEffect({
    id: 'giant_bane', bucket: 'onAttack', label: '诛将战镰',
    cooldownMs: TUNING.itemEffect.giantBane.cooldownMs, element: 'physical',
});
registerItemEffect({
    id: 'pack_call', bucket: 'onKill', label: '群嚎鹿角杖',
    cooldownMs: TUNING.itemEffect.packCall.cooldownMs, element: 'nature',
});
registerItemEffect({
    id: 'moss_carapace', bucket: 'onHurt', label: '苔甲',
    cooldownMs: TUNING.itemEffect.mossCarapace.cooldownMs, element: 'nature',
});
registerItemEffect({
    id: 'spring_root', bucket: 'onKill', label: '春根靴',
    cooldownMs: TUNING.itemEffect.springRoot.cooldownMs, element: 'nature',
});
registerItemEffect({
    id: 'grab_line', bucket: 'onKill', label: '拾攫腰带',
    cooldownMs: TUNING.itemEffect.grabLine.cooldownMs, element: 'physical',
});

/**
 * world 层统一分发：命中执行器才执行，概率未过不烧内部冷却，执行后登记冷却。
 * 元素命中过滤：注册表声明了元素时，本次命中必须携带该元素才触发；
 * 未提供 elements 的事件（击杀/受伤/施法）不做元素校验。
 */
export function dispatchItemEffects(world, run, profile, event, ctx, now = 0) {
    const entries = collectItemEffects(run, profile, event, now);
    const rng = world?.rng;
    for (const entry of entries) {
        const handler = HANDLERS[entry.effectId];
        if (!handler) continue;
        // 元素命中过滤：注册表声明了元素时，本次命中必须携带该元素才触发；
        // 未提供 elements 的事件（击杀/受伤/施法）不做元素校验。未命中也不烧内部冷却。
        const wantElement = entry.descriptor?.element || '';
        if (wantElement && Array.isArray(ctx?.elements) && !ctx.elements.includes(wantElement)) continue;
        // 概率判定：chance < 100 时走 world rng；未命中不执行、不登记冷却。
        const chance = Number(entry.descriptor?.chance);
        if (Number.isFinite(chance) && chance < 100 && rng && !rng.chance(chance / 100)) continue;
        handler(world, run, ctx, entry);
        markItemEffectCooldown(run, entry, now);
    }
}
