/**
 * 玩家公共库：账号级（跨角色槽共享）装备仓库。
 *
 * - 存档位于 SAVE_SLOTS_KEY 负载的 sharedStash 字段，不随角色切换/删除而丢失。
 * - 固定容量 sharedStashBase（默认 60 格），不享受角色仓库「余烬扩容 +30」权益。
 * - 只存放装备（有 slot 的物品）；符文/宝石等堆叠材料仍留在各角色 stackInventory。
 * - 公共库不可直接出售；取回到当前角色背包后再按普通背包规则处理。
 * - 职业与等级限制仍在装备时按 canEquip 校验（公共库只解决角色间转移）。
 */
import { TUNING } from '../config/tuning.js';
import { findItemById, materialKey, removeItemById, sanitizeItem } from './itemFactory.js';
import { INVENTORY_SIZE, addToInventory } from './player.js';

export function sharedStashCapacity() {
    const value = Number(TUNING.progression.sharedStashBase);
    return Number.isFinite(value) ? Math.max(0, Math.round(value)) : 60;
}

/** 只接受装备（有 slot 且非堆叠材料）；去重 id、封顶容量，非法项丢弃。 */
export function sanitizeSharedStash(raw) {
    const out = [];
    const seen = new Set();
    const cap = sharedStashCapacity();
    for (const entry of Array.isArray(raw) ? raw : []) {
        if (out.length >= cap) break;
        const item = sanitizeItem(entry);
        if (!item || !item.slot || materialKey(item)) continue;
        if (!item.id || seen.has(item.id)) continue;
        seen.add(item.id);
        out.push(item);
    }
    return out;
}

/** 从当前角色背包存入公共库：背包存在 / 非材料 / 公共库未满；失败不改动任何一侧。 */
export function moveToSharedStash(profile, sharedStash, itemId) {
    if (!profile || !Array.isArray(sharedStash)) return { ok: false, reason: '公共库不可用' };
    const item = findItemById(profile.inventory, itemId);
    if (!item) return { ok: false, reason: '物品不在背包中' };
    if (materialKey(item)) return { ok: false, reason: '堆叠材料自动进入角色堆叠库存，不占公共库' };
    if (!item.slot) return { ok: false, reason: '公共库只存放装备' };
    if (sharedStash.length >= sharedStashCapacity()) return { ok: false, reason: '公共库已满' };
    sharedStash.push(item);
    removeItemById(profile.inventory, itemId, 1);
    return { ok: true, item };
}

/** 从公共库取回到当前角色背包：容量/背包满检查先做；失败不丢公共库物品。 */
export function takeFromSharedStash(profile, sharedStash, itemId) {
    if (!profile || !Array.isArray(sharedStash)) return { ok: false, reason: '公共库不可用' };
    const item = findItemById(sharedStash, itemId);
    if (!item) return { ok: false, reason: '公共库中没有该物品' };
    if (profile.inventory.length >= INVENTORY_SIZE) return { ok: false, reason: '背包已满' };
    const result = addToInventory(profile, item);
    if (!result.ok) return result;
    removeItemById(sharedStash, itemId, 1);
    return { ok: true, item };
}
