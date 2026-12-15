/**
 * 暗黑回响 · 余烬服务
 *
 * 服务本身由服务器扣费；这里只负责把已确认的付费结果转成
 * 单机玩法物品。生成物沿用现有本地装备体系，不作为可交易资产。
 */

import { BASES, BASE_BY_KEY, RUNES } from './data/items.js';
import { INVENTORY_SIZE, addToInventory, addToStash, stashCapacity } from './player.js';
import { computeValue, createEquipment, itemRarityColor, makeRune } from './itemFactory.js';
import { clamp } from './data/core.js';

export const PAID_SERVICE = Object.freeze({
    RUNE_RANDOM_HIGH: 'rune_random_high',
    SOCKET_RANDOM: 'socket_random',
    SOCKET_MAX: 'socket_max',
    CRAFT_EQUIPMENT: 'craft_equipment',
});

export const LOW_RUNE_COUNT = 14;
export const HIGH_RUNE_FIRST = 15;
export const HIGH_RUNE_LAST = 25;

export const CRAFT_SLOTS = [
    { id: 'weapon', label: '武器' },
    { id: 'armor', label: '胸甲' },
    { id: 'helm', label: '头盔' },
    { id: 'shield', label: '盾牌' },
    { id: 'gloves', label: '手套' },
    { id: 'boots', label: '靴子' },
    { id: 'belt', label: '腰带' },
    { id: 'amulet', label: '项链' },
    { id: 'ring', label: '戒指' },
];

export function lowRuneOptions() {
    return RUNES.slice(0, LOW_RUNE_COUNT).map((rune, index) => {
        const number = index + 1;
        return {
            code: `rune_fixed_${String(number).padStart(2, '0')}`,
            number,
            key: rune.key,
            name: rune.name,
            label: `${String(number).padStart(2, '0')}号 · ${rune.name}`,
        };
    });
}

export function fixedRuneByCode(code) {
    return lowRuneOptions().find((option) => option.code === code) || null;
}

export function isPaidServiceCode(code) {
    if (!code) return false;
    if (code === PAID_SERVICE.RUNE_RANDOM_HIGH
        || code === PAID_SERVICE.SOCKET_RANDOM
        || code === PAID_SERVICE.SOCKET_MAX
        || code === PAID_SERVICE.CRAFT_EQUIPMENT) return true;
    return /^rune_fixed_(0[1-9]|1[0-4])$/.test(code);
}

export function basesForSlot(slot) {
    if (slot === 'weapon') return BASES.filter((base) => base.kind === 'weapon');
    return BASES.filter((base) => base.slot === slot);
}

export function canStorePaidItem(profile) {
    if (!profile) return false;
    return profile.inventory.length < INVENTORY_SIZE
        || profile.stash.length < stashCapacity(profile);
}

function groundId() {
    return `g${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
}

/** 优先背包，其次仓库；都满时掉在玩家脚边，避免已付费物品直接丢失。 */
export function grantPaidItem(profile, item, run) {
    const bag = addToInventory(profile, item);
    if (bag.ok) return { ok: true, item, where: bag.stacked ? 'stack' : 'inventory' };
    const stash = addToStash(profile, item);
    if (stash.ok) return { ok: true, item, where: 'stash' };
    if (run?.player) {
        run.groundItems.push({
            id: groundId(),
            item,
            x: run.player.x + 30,
            y: run.player.y,
            born: 0,
            color: itemRarityColor(item),
        });
        return { ok: true, item, where: 'ground' };
    }
    return { ok: false, item, error: '背包与仓库已满，请先腾出空间' };
}

export function makeRuneServiceItem(code, rng) {
    if (code === PAID_SERVICE.RUNE_RANDOM_HIGH) {
        const pool = RUNES.slice(HIGH_RUNE_FIRST - 1, HIGH_RUNE_LAST);
        const picked = rng.weighted(pool, (rune) => {
            const index = RUNES.indexOf(rune);
            return Math.max(1, 12 - (index - (HIGH_RUNE_FIRST - 1)));
        });
        return makeRune(picked.key);
    }
    const fixed = fixedRuneByCode(code);
    return fixed ? makeRune(fixed.key) : null;
}

/** 只接受无孔白板/精良底材，避免覆盖已有孔与已镶嵌符文。 */
export function validateSocketService(profile, itemId) {
    const item = (profile?.inventory || []).find((entry) => entry.id === itemId);
    if (!item) return { ok: false, error: '装备不在背包中' };
    if (item.rarity !== 'normal' && item.rarity !== 'superior') {
        return { ok: false, error: '只能对白色或精良底材打孔' };
    }
    const max = BASE_BY_KEY[item.baseKey]?.sockets || 0;
    if (max <= 0) return { ok: false, error: '这种底材不能打孔' };
    if ((item.sockets || []).length > 0) return { ok: false, error: '该装备已有孔，不能重复打孔' };
    return { ok: true, item, max };
}

export function applySocketCount(item, count) {
    const base = BASE_BY_KEY[item.baseKey];
    const max = base?.sockets || 0;
    const n = clamp(Math.round(count) || 1, 1, max);
    item.sockets = new Array(n).fill(null);
    item.maxSockets = n;
    item.value = computeValue(item);
    return { ok: true, item, count: n, max };
}

export function eligibleSocketItems(profile) {
    return (profile?.inventory || []).filter((item) => validateSocketService(profile, item.id).ok);
}

export function craftServiceItem(profile, slot, baseKey, rng) {
    const base = BASE_BY_KEY[baseKey];
    if (!base) return { ok: false, error: '底材不存在' };
    const valid = slot === 'weapon' ? base.kind === 'weapon' : base.slot === slot;
    if (!valid) return { ok: false, error: '底材与部位不匹配' };
    const depth = Math.max(1, Number(profile?.selectedDepth) || 1);
    const ilvl = clamp(Math.max(base.req || 1, depth * 8 + 4, (profile?.level || 1) + 2), 1, 90);
    const rarity = rng.chance(0.3) ? 'rare' : 'magic';
    const item = createEquipment(rng, ilvl, rarity, base.key);
    return { ok: true, item, base, rarity, ilvl };
}

export function serviceResultText(kind, payload) {
    if (kind === 'rune') return payload.item?.name || '符文';
    if (kind === 'socket') return `${payload.item?.name || '装备'}：${payload.count}/${payload.max} 孔`;
    if (kind === 'craft') return payload.item?.name || '装备';
    return '服务完成';
}
