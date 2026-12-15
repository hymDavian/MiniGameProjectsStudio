/** 角色独立材料库存。熔炉只持有预留凭证，数量只在成功消费时变更。 */
import { createStackInventory, materialKey, stackItemFromMaterialKey } from './itemFactory.js';

export const TUTORIAL_MATERIAL_KEYS = ['rune1', 'rune2', 'gem1', 'gem2', 'gem3'];

export function tutorialMaterialKey(profile, rewardKey) {
    if (rewardKey === 'rune1') return 'rune:Tir';
    if (rewardKey === 'rune2') return ['sorceress', 'druid'].includes(profile.classId) ? 'rune:Ral' : 'rune:El';
    return /^gem[123]$/.test(rewardKey) ? 'gem:ruby:0' : '';
}

export function markTutorialReceived(profile, item) {
    const t = profile?.tutorial;
    if (!t || !item) return;
    const key = Object.keys(t.ids).find((name) => t.ids[name] === item.id);
    if (key) {
        if (!t.received) t.received = {};
        t.received[key] = true;
    }
}

export function stackCount(profile, key) {
    return Math.max(0, Number(profile?.stackInventory?.[key]) || 0);
}

export function reservedCount(cube, key) {
    return (cube || []).filter((entry) => entry && typeof entry === 'object' && entry.materialKey === key).length;
}

export function availableCount(profile, key, cube = []) {
    return Math.max(0, stackCount(profile, key) - reservedCount(cube, key));
}

export function addStackMaterial(profile, item, migrating = false) {
    const key = materialKey(item);
    if (!profile || !key) return { ok: false, reason: '材料不存在' };
    const t = profile.tutorial;
    const reward = t && Object.keys(t.ids).find((name) => t.ids[name] === item.id);
    if (!migrating && reward && (t.received?.[reward] || t.consumed?.[reward])) return { ok: true, stacked: true, duplicate: true, item, count: 0, materialKey: key };
    if (!profile.stackInventory) profile.stackInventory = createStackInventory();
    const count = Number.isFinite(Number(item.stack)) && Number(item.stack) > 0 ? Math.floor(Number(item.stack)) : 1;
    const next = stackCount(profile, key) + count;
    if (!Number.isSafeInteger(next)) return { ok: false, reason: '材料数量超出可保存范围' };
    profile.stackInventory[key] = next;
    markTutorialReceived(profile, item);
    return { ok: true, stacked: true, item, count, materialKey: key };
}

/** 给教学材料保留有限的来源账本；普通材料无需保存每一份实例。 */
export function materialUnit(profile, key, cube = [], preferTutorial = false) {
    if (availableCount(profile, key, cube) <= 0) return null;
    const item = stackItemFromMaterialKey(key);
    if (!item) return null;
    const t = profile.tutorial;
    if (t?.active) {
        const held = TUTORIAL_MATERIAL_KEYS.filter((name) => tutorialMaterialKey(profile, name) === key
            && t.received?.[name] && !t.consumed?.[name]);
        const reward = held.find((name) => !(cube || []).some((entry) => entry?.tutorialId === t.ids[name]));
        const reservedOrdinary = (cube || []).filter((entry) => entry?.materialKey === key && !entry.tutorialId).length;
        const ordinaryAvailable = stackCount(profile, key) - held.length - reservedOrdinary;
        if (reward && (preferTutorial || ordinaryAvailable <= 0)) item.tutorialId = t.ids[reward];
    }
    return item;
}

export function consumeMaterialUnits(profile, units) {
    const counts = {};
    for (const unit of units) {
        const key = materialKey(unit);
        if (!key) return false;
        counts[key] = (counts[key] || 0) + 1;
    }
    // 先完整检查再提交，失败不发生部分扣除。
    if (Object.keys(counts).some((key) => stackCount(profile, key) < counts[key])) return false;
    for (const key of Object.keys(counts)) profile.stackInventory[key] -= counts[key];
    const t = profile.tutorial;
    if (t) {
        if (!t.consumed) t.consumed = {};
        for (const unit of units) {
            const reward = TUTORIAL_MATERIAL_KEYS.find((name) => t.ids[name] === unit.tutorialId);
            if (reward) t.consumed[reward] = true;
        }
    }
    return true;
}

/** 无副作用地解析熔炉的装备引用与每份材料预留。失效时整份输入无效。 */
export function resolveCubeItems(profile, cube = []) {
    if (!profile || cube.length > 7) return [];
    const items = [];
    const counts = {};
    const ids = new Set();
    for (const entry of cube) {
        if (typeof entry === 'string') {
            if (ids.has(entry)) return [];
            const item = profile.inventory.find((it) => it.id === entry);
            if (!item || materialKey(item)) return [];
            items.push(item);
            ids.add(entry);
        } else if (entry && typeof entry === 'object') {
            if (!entry.id || ids.has(entry.id)) return [];
            const item = stackItemFromMaterialKey(entry.materialKey);
            if (!item) return [];
            const key = entry.materialKey;
            counts[key] = (counts[key] || 0) + 1;
            if (counts[key] > stackCount(profile, key)) return [];
            item.id = entry.id;
            if (entry.tutorialId) item.tutorialId = entry.tutorialId;
            items.push(item);
            ids.add(entry.id);
        } else return [];
    }
    return items;
}

export function stackEntries(profile, cube = []) {
    return Object.keys(createStackInventory()).map((key) => ({
        key, item: stackItemFromMaterialKey(key), count: stackCount(profile, key),
        reserved: reservedCount(cube, key), available: availableCount(profile, key, cube),
    }));
}
