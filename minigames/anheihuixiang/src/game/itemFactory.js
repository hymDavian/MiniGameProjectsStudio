/**
 * 装备生成、词缀、镶嵌、符文之语与物品工具。
 */

import { BASES, BASE_BY_KEY, AFFIXES, UNIQUES, UNIQUE_BY_KEY, SETS, GEM_BY_KEY, GEM_TIER_NAMES, RUNES, RUNE_BY_KEY, RUNEWORDS, RUNEWORD_BY_KEY, RARE_PREFIX_NAMES, RARE_SUFFIX_NAMES } from './data/items.js';
import { clamp, RARITIES, rarityOf } from './data/core.js';
import { TUNING } from '../config/tuning.js';
import { diagnostics } from './stageDiagnostics.js';
import { sanitizeWorldstoneItem, WORLDSTONE_KEY, WORLDSTONE_NAME } from './worldstone.js';

let itemSeq = 1;
function nextItemId() {
    return `i${Date.now().toString(36)}${(itemSeq++).toString(36)}${Math.floor(Math.random() * 4096).toString(36)}`;
}

/* ------------------------------------------------------------------ */
/* 耐久度                                                              */
/* ------------------------------------------------------------------ */

/** 有耐久度的装备部位；戒指、项链不磨损。 */
const DURABILITY_BASE = {
    weapon: 55, armor: 60, helm: 45, shield: 50, gloves: 35, boots: 35, belt: 30,
};

export function itemHasDurability(item) {
    return !!item && Object.prototype.hasOwnProperty.call(DURABILITY_BASE, item.kind);
}

export function maxDurabilityFor(item) {
    if (!itemHasDurability(item)) return 0;
    const base = BASE_BY_KEY[item.baseKey];
    let max = DURABILITY_BASE[item.kind] + (base?.tier || 0) * 14;
    // 无形装备更脆，而且无法修理。
    if (item.ethereal) max = Math.max(8, Math.round(max * 0.6));
    return max;
}

/** 创建与旧档迁移共用：缺少耐久字段时按当前装备补满。 */
export function ensureDurability(item) {
    if (!item || typeof item !== 'object') return item;
    if (!itemHasDurability(item)) {
        item.durability = 0;
        item.maxDurability = 0;
        return item;
    }
    const max = Math.max(1, Math.round(Number(item.maxDurability) || maxDurabilityFor(item)));
    item.maxDurability = max;
    const current = Number(item.durability);
    item.durability = Number.isFinite(current) ? clamp(Math.round(current), 0, max) : max;
    return item;
}

export function isItemBroken(item) {
    return itemHasDurability(item) && (Number(item.durability) || 0) <= 0;
}

export function durabilityStatus(item) {
    if (!itemHasDurability(item)) return null;
    const max = Math.max(1, Math.round(Number(item.maxDurability) || maxDurabilityFor(item)));
    const current = clamp(Math.round(Number(item.durability) || 0), 0, max);
    return {
        current,
        max,
        broken: current <= 0,
        low: current > 0 && current <= Math.max(1, Math.round(max * 0.2)),
        repairable: !item.ethereal && current < max,
    };
}

/** 每点耐久修理费用随物等提高，至少 1 金币。 */
export function repairCost(item) {
    const status = durabilityStatus(item);
    if (!status || !status.repairable) return 0;
    const missing = status.max - status.current;
    const perPoint = Math.max(1, Math.round(1 + (item.ilvl || 1) * 0.12));
    return Math.max(5, Math.round(missing * perPoint * TUNING.item.durabilityRepairGoldPerPoint));
}

export function canRepairItem(item) {
    const status = durabilityStatus(item);
    return !!status && status.repairable && repairCost(item) > 0;
}

export function repairItemDurability(item) {
    const status = durabilityStatus(item);
    if (!status || !status.repairable) return false;
    item.durability = status.max;
    return true;
}

/** 返回本次磨损后是否刚好损坏。 */
export function wearDurability(item, amount = 1) {
    if (!itemHasDurability(item) || amount <= 0) return false;
    const before = Number(item.durability) || 0;
    if (before <= 0) return false;
    item.durability = Math.max(0, Math.round(before - amount));
    return before > 0 && item.durability <= 0;
}

/** 蓝色/稀有装备自然掉落最多 1 孔；更多孔只能来自“工匠”词条。 */
function rollNonWhiteSockets(rng, item, baseSocketCap) {
    // 项链/戒指不允许打孔，孔位恒为 0。
    if (item.kind === 'amulet' || item.kind === 'ring') return;
    if (baseSocketCap <= 0) return;
    if (item.rarity === 'magic' && baseSocketCap >= 2 && rng.chance(TUNING.item.artisanAffixChance)) {
        const n = rng.int(2, baseSocketCap);
        item.sockets = new Array(n).fill(null);
        item.maxSockets = n;
        item.socketAffix = true;
        item.affixes.push({
            id: 'artisan_sockets',
            label: '工匠的',
            kind: 'prefix',
            stat: 'sockets',
            value: n,
            tier: 0,
        });
        return;
    }
    const chance = item.rarity === 'rare' ? TUNING.item.rareSocketChance : TUNING.item.magicSocketChance;
    if (rng.chance(chance)) {
        item.sockets = [null];
        item.maxSockets = 1;
    }
}

export function rollRarity(rng, mf = 0, tier = 'normal', dropDepth) {
    const table = Object.assign({}, TUNING.rarity[tier] || TUNING.rarity.normal);
    const f = Math.max(0, mf) / 100;
    table.magic *= 1 + f * TUNING.loot.mfMagicMult;
    table.rare *= 1 + f * TUNING.loot.mfRareMult;
    table.set *= 1 + f * TUNING.loot.mfSetMult;
    table.unique *= 1 + f * TUNING.loot.mfUniqueMult;
    const keys = Object.keys(table).filter((k) => table[k] > 0);
    const rolled = keys.length ? rng.weighted(keys, (k) => table[k]) : 'normal';
    if (dropDepth != null) diagnostics?.weights(tier, dropDepth, mf, table, rolled);
    return rolled;
}

function eligibleBases(ilvl) {
    const maxReq = Math.max(4, ilvl + TUNING.item.baseReqMargin);
    const list = BASES.filter((b) => b.req <= maxReq);
    return list.length ? list : [BASES[0]];
}

function pickBase(rng, ilvl) {
    const list = eligibleBases(ilvl);
    const byCat = {};
    for (const b of list) {
        const cat = b.kind === 'weapon' ? 'weapon' : b.slot;
        (byCat[cat] || (byCat[cat] = [])).push(b);
    }
    const weights = TUNING.item.categoryWeights;
    const available = Object.keys(byCat);
    const cats = available.filter((c) => weights[c] > 0);
    const pool = cats.length ? cats : available;
    const cat = rng.weighted(pool, (c) => Math.max(0.0001, weights[c] || 0));
    const candidates = byCat[cat] || list;
    return rng.weighted(candidates, (b) => 1 + b.tier * TUNING.item.baseTierWeight);
}

function pickupUnique(rng, ilvl) {
    const win = TUNING.item.uniqueIlvlWindow;
    // 对称物等区间：深层不再反复甩出老低物等暗金；守门者专属暗金走专属掉落，不受此限。
    const list = UNIQUES.filter((u) => u.ilvl >= ilvl - win && u.ilvl <= ilvl + win);
    if (!list.length) return null;
    return rng.weighted(list, (u) => Math.max(1, 26 - Math.abs(u.ilvl - ilvl) * TUNING.item.uniqueWeightFalloff));
}

function pickupSetPiece(rng, ilvl) {
    const win = TUNING.item.setIlvlWindow;
    const pool = [];
    for (const set of SETS) {
        for (const piece of set.pieces) {
            if (piece.ilvl >= ilvl - win && piece.ilvl <= ilvl + win) pool.push({ set, piece });
        }
    }
    if (!pool.length) return null;
    return rng.weighted(pool, (p) => Math.max(1, 20 - Math.abs(p.piece.ilvl - ilvl) * TUNING.item.setWeightFalloff));
}

export function rollDropItem(rng, options = {}) {
    const ilvl = clamp(Math.round(options.ilvl || 1), 1, 99);
    const mf = options.mf || 0;
    const tier = options.tier || 'normal';
    const rarity = options.rarity || rollRarity(rng, mf, tier, options.dropDepth);

    if (rarity === 'unique') {
        const unique = pickupUnique(rng, ilvl);
        if (unique) return createUniqueItem(rng, unique, ilvl);
        return createEquipment(rng, ilvl, 'rare');
    }
    if (rarity === 'set') {
        const picked = pickupSetPiece(rng, ilvl);
        if (picked) return createSetItem(rng, picked.set, picked.piece, ilvl);
        return createEquipment(rng, ilvl, 'rare');
    }
    return createEquipment(rng, ilvl, rarity);
}

export function createEquipment(rng, ilvl, rarity, forceBaseKey) {
    const base = forceBaseKey ? BASE_BY_KEY[forceBaseKey] : pickBase(rng, ilvl);
    const item = {
        id: nextItemId(),
        kind: base.kind,
        baseKey: base.key,
        baseName: base.name,
        name: base.name,
        rarity,
        ilvl,
        req: base.req,
        ethereal: false,
        affixes: [],
        mods: [],
        sockets: [],
        // 这里记录“实际已开出的孔”，底材容量由 BASE_BY_KEY 单独查询。
        maxSockets: 0,
        socketAffix: false,
        runeword: null,
        stack: 1,
        value: base.value,
        speed: base.speed || 1,
        weaponType: base.weaponType || null,
        slot: base.kind === 'weapon' ? 'weapon' : base.slot,
        baseDamage: base.damage ? [base.damage[0], base.damage[1]] : null,
        baseDefense: base.defense || 0,
    };

    const canEthereal = ['weapon', 'armor', 'helm', 'shield'].indexOf(base.kind) >= 0;
    const etherealMult = 1 + TUNING.item.etherealPower;
    if (canEthereal && rng.chance(TUNING.item.etherealChance)) {
        item.ethereal = true;
        if (item.baseDamage) {
            item.baseDamage = [
                Math.max(1, Math.round(item.baseDamage[0] * etherealMult)),
                Math.max(2, Math.round(item.baseDamage[1] * etherealMult)),
            ];
        }
        if (item.baseDefense) item.baseDefense = Math.round(item.baseDefense * etherealMult);
    }

    if (rarity === 'superior') {
        item.name = `精良的${base.name}`;
        const min = Math.min(TUNING.item.superiorAffixMin, TUNING.item.superiorAffixMax);
        const max = Math.max(TUNING.item.superiorAffixMin, TUNING.item.superiorAffixMax);
        item.mods.push(item.baseDamage
            ? { stat: 'enhancedDamage', value: rng.int(min, max) }
            : { stat: 'enhancedDefense', value: rng.int(min, max) });
    }

    const baseSocketCap = base.sockets || 0;
    if ((rarity === 'normal' || rarity === 'superior') && baseSocketCap > 0 && rng.chance(TUNING.item.whiteSocketChance)) {
        const n = rng.int(1, baseSocketCap);
        item.sockets = new Array(n).fill(null);
        item.maxSockets = n;
    }

    if (rarity === 'magic') {
        const count = rng.chance(TUNING.item.magicOneAffixChance) ? 1 : 2;
        rollAffixes(rng, item, count, ilvl);
        rollNonWhiteSockets(rng, item, baseSocketCap);
    } else if (rarity === 'rare') {
        const min = Math.min(TUNING.item.rareAffixMin, TUNING.item.rareAffixMax);
        const max = Math.max(TUNING.item.rareAffixMin, TUNING.item.rareAffixMax);
        rollAffixes(rng, item, rng.int(min, max), ilvl);
        // 独立传奇副词缀槽：不占前后缀额度，仅高层稀有装概率获得。
        if (ilvl >= TUNING.item.legendAffixMinIlvl && rng.chance(TUNING.item.legendAffixChance)) {
            rollLegendAffix(rng, item, ilvl);
        }
        rollNonWhiteSockets(rng, item, baseSocketCap);
    }

    // “学者”词条：额外降低这件装备的使用等级需求（装备专属属性，不进入玩家面板）。
    const reqReduction = (item.affixes || []).filter((a) => a.stat === 'reqReduction').reduce((s, a) => s + a.value, 0);
    if (reqReduction > 0) item.req = Math.max(1, base.req - reqReduction);

    if (rarity === 'magic' || rarity === 'rare') {
        const prefix = item.affixes.find((a) => a.kind === 'prefix');
        const suffix = item.affixes.find((a) => a.kind === 'suffix');
        if (rarity === 'rare') {
            const p = prefix ? prefix.label.replace(/的$/, '') : rng.pick(RARE_PREFIX_NAMES).replace(/的$/, '');
            const s = suffix ? suffix.label : rng.pick(RARE_SUFFIX_NAMES);
            item.name = `${p}${base.name}${s}`;
        } else {
            item.name = `${prefix ? prefix.label : ''}${base.name}${suffix ? suffix.label : ''}`;
        }
        if (item.socketAffix) {
            const suffix = item.affixes.find((a) => a.kind === 'suffix');
            item.name = `工匠的${base.name}${suffix ? suffix.label : ''}`;
        }
    }

    maybeAddHelmetReveal(rng, item);
    ensureDurability(item);
    item.value = computeValue(item);
    return item;
}

function rollAffixes(rng, item, count, ilvl) {
    const slot = item.slot;
    const prefixes = AFFIXES.filter((a) => a.kind === 'prefix' && a.slots.indexOf(slot) >= 0 && a.tiers[0][0] <= ilvl);
    const suffixes = AFFIXES.filter((a) => a.kind === 'suffix' && a.slots.indexOf(slot) >= 0 && a.tiers[0][0] <= ilvl);
    const used = new Set();
    let p = 0;
    let s = 0;
    for (let i = 0; i < count; i++) {
        const canPrefix = p <= s && prefixes.length > 0 && p < TUNING.item.maxPrefixCount;
        const canSuffix = suffixes.length > 0 && s < TUNING.item.maxSuffixCount;
        const bucket = canPrefix ? prefixes : (canSuffix ? suffixes : []);
        if (!bucket.length) continue;
        const candidates = bucket.filter((a) => !used.has(a.id));
        if (!candidates.length) continue;
        const affix = rng.weighted(candidates, (a) => a.weight);
        used.add(affix.id);
        if (affix.kind === 'prefix') p++;
        else s++;
        const tiers = affix.tiers.filter((t) => t[0] <= ilvl);
        let idx = Math.max(0, tiers.length - 1);
        if (idx > 0 && rng.chance(TUNING.item.affixTierDowngradeChance)) idx--;
        const tier = tiers[idx] || affix.tiers[0];
        const value = rng.int(tier[1], tier[2]);
        item.affixes.push({
            id: affix.id,
            label: affix.label,
            kind: affix.kind,
            stat: affix.stat,
            value,
            tier: idx,
        });
    }
}

/** 独立传奇副词缀：从标记 legend 的高层特化词缀池中抽取，不占前后缀额度。 */
function rollLegendAffix(rng, item, ilvl) {
    const slot = item.slot;
    const pool = AFFIXES.filter((a) => a.legend && a.slots.indexOf(slot) >= 0 && a.tiers[0][0] <= ilvl);
    if (!pool.length) return;
    const affix = rng.weighted(pool, (a) => a.weight);
    const tiers = affix.tiers.filter((t) => t[0] <= ilvl);
    let idx = Math.max(0, tiers.length - 1);
    if (idx > 0 && rng.chance(TUNING.item.affixTierDowngradeChance)) idx--;
    const tier = tiers[idx] || affix.tiers[0];
    const value = rng.int(tier[1], tier[2]);
    item.affixes.push({
        id: affix.id,
        label: affix.label,
        kind: 'legend',
        stat: affix.stat,
        value,
        tier: idx,
    });
}

const HELMET_REVEAL_RARITIES = new Set(['magic', 'rare', 'set', 'unique']);

/**
 * 蓝色及以上头盔有 20% 概率附带照亮范围，数值为 +1 或 +2 格，最多 +2。
 * 只有头盔生效；普通/精良底材不会获得该加成。
 */
function maybeAddHelmetReveal(rng, item) {
    if (!item || item.slot !== 'helm') return;
    if (!HELMET_REVEAL_RARITIES.has(item.rarity)) return;
    if (!rng.chance(TUNING.item.helmetRevealChance)) return;
    const already = (item.mods || []).some((m) => m.stat === 'revealBonus' || m.stat === 'lightRadius');
    if (already) return;
    item.mods.push({
        stat: 'revealBonus',
        value: rng.int(TUNING.item.helmetRevealMin, Math.max(TUNING.item.helmetRevealMin, TUNING.item.helmetRevealMax)),
    });
}

function rollMods(rng, defs) {
    const out = [];
    for (const def of defs || []) {
        const value = def.value !== undefined
            ? def.value
            : rng.int(def.min, def.max);
        out.push({ stat: def.stat, value });
    }
    return out;
}

export function createUniqueItem(rng, unique, ilvl) {
    const base = BASE_BY_KEY[unique.baseKey];
    const item = {
        id: nextItemId(),
        kind: base.kind,
        baseKey: base.key,
        baseName: base.name,
        name: unique.name,
        rarity: 'unique',
        ilvl: Math.max(ilvl, unique.ilvl),
        req: Math.max(base.req, unique.ilvl - 3),
        ethereal: false,
        affixes: [],
        mods: rollMods(rng, unique.mods),
        sockets: [],
        maxSockets: 0,
        runeword: null,
        stack: 1,
        value: 0,
        speed: base.speed || 1,
        weaponType: base.weaponType || null,
        slot: base.kind === 'weapon' ? 'weapon' : base.slot,
        baseDamage: base.damage ? [base.damage[0], base.damage[1]] : null,
        baseDefense: base.defense || 0,
        uniqueKey: unique.key,
        uniqueEffectId: unique.uniqueEffectId || null,
        flavor: unique.flavor,
    };
    maybeAddHelmetReveal(rng, item);
    ensureDurability(item);
    item.value = computeValue(item);
    return item;
}

export function createSetItem(rng, set, piece, ilvl) {
    const base = BASE_BY_KEY[piece.baseKey];
    const item = {
        id: nextItemId(),
        kind: base.kind,
        baseKey: base.key,
        baseName: base.name,
        name: piece.name,
        rarity: 'set',
        ilvl: Math.max(ilvl, piece.ilvl),
        req: Math.max(base.req, piece.ilvl - 4),
        ethereal: false,
        affixes: [],
        mods: rollMods(rng, piece.mods),
        sockets: [],
        maxSockets: 0,
        runeword: null,
        stack: 1,
        value: 0,
        speed: base.speed || 1,
        weaponType: base.weaponType || null,
        slot: base.kind === 'weapon' ? 'weapon' : base.slot,
        baseDamage: base.damage ? [base.damage[0], base.damage[1]] : null,
        baseDefense: base.defense || 0,
        setKey: set.key,
        setName: set.name,
        setPieceKey: piece.key,
        setTotal: set.pieces.length,
        uniqueEffectId: piece.uniqueEffectId || null,
    };
    maybeAddHelmetReveal(rng, item);
    ensureDurability(item);
    item.value = computeValue(item);
    return item;
}

export function makeRune(runeKey) {
    const def = RUNE_BY_KEY[runeKey] || RUNES[0];
    const idx = RUNES.indexOf(def);
    return {
        id: nextItemId(),
        kind: 'rune',
        rarity: 'rune',
        runeKey: def.key,
        name: def.name,
        tier: idx,
        stack: 1,
        req: 1,
        value: Math.round(TUNING.item.runeValueBase * Math.pow(idx + 1, TUNING.item.runeValueExponent)),
    };
}

export function makeGem(gemKey, tier) {
    const def = GEM_BY_KEY[gemKey] || GEM_BY_KEY.ruby;
    const t = clamp(tier | 0, 0, 4);
    return {
        id: nextItemId(),
        kind: 'gem',
        rarity: 'gem',
        gemKey: def.key,
        tier: t,
        name: `${GEM_TIER_NAMES[t]}的${def.name}`,
        stack: 1,
        req: 1,
        value: Math.round(TUNING.item.gemValueBase * (t + 1) * (t + 1)),
    };
}

export function rollRune(rng, depth) {
    const maxIndex = clamp(
        TUNING.item.runeMaxIndexBase + Math.floor(depth * TUNING.item.runeDepthStep),
        TUNING.item.runeMaxIndexBase,
        RUNES.length - 1,
    );
    const pool = RUNES.slice(0, maxIndex + 1);
    const rune = rng.weighted(pool, (r) => r.weight);
    return makeRune(rune.key);
}

export function rollGem(rng, depth) {
    let tier = Math.floor((depth - 1) / TUNING.item.gemTierDepthDivisor)
        + (rng.chance(TUNING.item.gemTierBonusChance) ? 1 : 0);
    tier = clamp(tier, 0, 4);
    const def = rng.pick(Object.values(GEM_BY_KEY));
    return makeGem(def.key, tier);
}

export const STACKED_RUNE_KEYS = RUNES.map((rune) => rune.key);
export const STACKED_GEM_KEYS = Object.keys(GEM_BY_KEY);

/** 堆叠页的稳定材料键：世界之石碎片、33 种符文与 6×5 种宝石。 */
export function materialKey(item) {
    if (!item) return '';
    if (item.kind === 'shard') return WORLDSTONE_KEY;
    if (item.kind === 'rune' && RUNE_BY_KEY[item.runeKey]) return `rune:${item.runeKey}`;
    if (item.kind === 'gem' && GEM_BY_KEY[item.gemKey]) return `gem:${item.gemKey}:${clamp(item.tier | 0, 0, 4)}`;
    return '';
}

export function createStackInventory(raw = null) {
    const result = { [WORLDSTONE_KEY]: 0 };
    for (const key of STACKED_RUNE_KEYS) result[`rune:${key}`] = 0;
    for (const key of STACKED_GEM_KEYS) {
        for (let tier = 0; tier < 5; tier++) result[`gem:${key}:${tier}`] = 0;
    }
    if (raw && typeof raw === 'object') {
        for (const key of Object.keys(result)) {
            const value = Number(raw[key]);
            if (Number.isFinite(value) && value > 0) result[key] = Math.min(Number.MAX_SAFE_INTEGER, Math.floor(value));
        }
    }
    return result;
}

export function stackItemFromMaterialKey(key, count = 1) {
    if (typeof key !== 'string') return null;
    if (key === WORLDSTONE_KEY) {
        return {
            id: `stack:${key}`,
            kind: 'shard',
            name: WORLDSTONE_NAME,
            materialKey: key,
            stack: Math.max(1, Math.floor(count) || 1),
            rarity: 'normal',
            value: 0,
        };
    }
    if (key.indexOf('rune:') === 0) {
        const runeKey = key.slice(5);
        if (!RUNE_BY_KEY[runeKey]) return null;
        const item = makeRune(runeKey);
        item.id = `stack:${key}`;
        item.stack = Math.max(1, Math.floor(count));
        return item;
    }
    if (key.indexOf('gem:') === 0) {
        const parts = key.split(':');
        const gemKey = parts[1];
        const tier = Number(parts[2]);
        if (!GEM_BY_KEY[gemKey] || !Number.isInteger(tier) || tier < 0 || tier > 4) return null;
        const item = makeGem(gemKey, tier);
        item.id = `stack:${key}`;
        item.stack = Math.max(1, Math.floor(count));
        return item;
    }
    return null;
}

export function isStackable(item) {
    // 运行中的独立材料已迁入角色堆叠库存；保留 false 避免旧接口再次改变装备格位语义。
    return false;
}

export function stackKey(item) {
    if (!item) return '';
    if (item.kind === 'rune') return `rune:${item.runeKey}`;
    if (item.kind === 'gem') return `gem:${item.gemKey}:${item.tier}`;
    return `item:${item.id}`;
}

export function addItemToList(list, item, maxSlots = 50) {
    if (isStackable(item)) {
        const found = list.find((it) => stackKey(it) === stackKey(item));
        if (found) {
            found.stack = (found.stack || 1) + (item.stack || 1);
            return { ok: true, stacked: true, item: found };
        }
    }
    if (list.length >= maxSlots) return { ok: false, reason: '背包已满' };
    list.push(item);
    return { ok: true, item };
}

export function removeItemById(list, id, count = 1) {
    const index = list.findIndex((it) => it.id === id);
    if (index < 0) return null;
    const item = list[index];
    if (isStackable(item) && count < (item.stack || 1)) {
        item.stack -= count;
        return item;
    }
    list.splice(index, 1);
    return item;
}

export function findItemById(list, id) {
    return (list || []).find((it) => it.id === id) || null;
}

/** 仅判断职业是否无法使用（不含等级限制）；供一键出售的「职业不可用」筛选复用。 */
export function isClassIncompatible(item, classId) {
    if (!item || !classId) return false;
    if (item.kind === 'rune' || item.kind === 'gem') return false;
    if (item.kind === 'weapon') {
        const base = BASE_BY_KEY[item.baseKey];
        if (base?.classes && base.classes.indexOf(classId) < 0) return true;
    }
    if (item.kind === 'shield' && classId !== 'paladin') return true;
    return false;
}

export function canEquip(item, classId, level) {
    if (!item || !item.slot) return { ok: false, reason: '不是可装备物品' };
    if (item.kind === 'rune' || item.kind === 'gem') return { ok: false, reason: '不能装备' };
    if (isClassIncompatible(item, classId)) {
        return { ok: false, reason: item.kind === 'shield' ? '只有圣骑士可以装备盾牌' : '该职业无法使用这种武器' };
    }
    if (level < (item.req || 1)) {
        return { ok: false, reason: `需要等级 ${item.req}` };
    }
    return { ok: true };
}

export function socketItem(item, socketable, rng) {
    if (!item || !item.sockets) return { ok: false, reason: '该装备没有孔' };
    const empty = item.sockets.findIndex((s) => !s);
    if (empty < 0) return { ok: false, reason: '没有空孔' };
    if (socketable.kind !== 'rune' && socketable.kind !== 'gem') return { ok: false, reason: '只能镶嵌符文或宝石' };

    if (socketable.kind === 'rune') {
        const def = RUNE_BY_KEY[socketable.runeKey];
        item.sockets[empty] = {
            kind: 'rune',
            key: socketable.runeKey,
            name: def.name,
            color: '#f08a3c',
            mods: Object.assign({}, def.stat),
        };
    } else {
        const def = GEM_BY_KEY[socketable.gemKey];
        const tier = clamp(socketable.tier | 0, 0, 4);
        item.sockets[empty] = {
            kind: 'gem',
            key: socketable.gemKey,
            name: `${GEM_TIER_NAMES[tier]}的${def.name}`,
            color: def.color,
            mods: Object.assign({}, def.tiers[tier].mods),
        };
    }

    let matched = null;
    if ((item.rarity === 'normal' || item.rarity === 'superior') && item.sockets.every((s) => s && s.kind === 'rune')) {
        const word = RUNEWORDS.find((w) => {
            if (w.runes.length !== item.sockets.length) return false;
            const baseKind = item.kind === 'weapon' ? item.weaponType : item.kind;
            if (w.bases.indexOf(baseKind) < 0) return false;
            return w.runes.every((r, i) => item.sockets[i].key === r);
        });
        if (word) {
            item.runeword = {
                key: word.key,
                name: word.name,
                mods: rollMods(rng, word.mods),
                desc: word.desc,
            };
            item.name = `${word.name} ${item.baseName}`;
            item.value = computeValue(item);
            matched = word;
        }
    }
    return { ok: true, runeword: matched, slot: empty };
}

export function itemStats(item) {
    const stats = {};
    const add = (k, v) => {
        if (typeof v !== 'number' || !isFinite(v)) return;
        stats[k] = (stats[k] || 0) + v;
    };
    // reqReduction 是装备专属的需求等级减免，不汇总为玩家面板属性。
    for (const a of item?.affixes || []) if (a.stat !== 'reqReduction') add(a.stat, a.value);
    for (const m of item?.mods || []) add(m.stat, m.value);
    for (const s of item?.sockets || []) {
        if (!s) continue;
        for (const k of Object.keys(s.mods || {})) add(k, s.mods[k]);
    }
    for (const m of item?.runeword?.mods || []) add(m.stat, m.value);
    return stats;
}

/**
 * 装备对比用纯派生：枚举候选与已装备词条的并集，返回逐项净增减。
 * 只读派生，不修改两件装备；reqReduction 沿用 itemStats 口径不计入面板。
 * 返回 [{ stat, value: 候选 - 已有, base: 候选值, other: 已有值 }]。
 */
export function diffItemStats(candidate, current) {
    const a = itemStats(candidate);
    const b = itemStats(current);
    const order = [];
    const seen = new Set();
    for (const k of Object.keys(a)) { order.push(k); seen.add(k); }
    for (const k of Object.keys(b)) if (!seen.has(k)) { order.push(k); seen.add(k); }
    const out = [];
    for (const stat of order) {
        if (stat === 'reqReduction') continue;
        const va = a[stat] || 0;
        const vb = b[stat] || 0;
        const value = Math.round((va - vb) * 10) / 10;
        out.push({ stat, value, base: va, other: vb, flat: Math.abs(value) < 0.1 });
    }
    return out;
}

export function computeValue(item) {
    const base = BASE_BY_KEY[item.baseKey];
    const cfg = TUNING.item;
    const mult = item.rarity === 'unique' ? cfg.valueUniqueMult
        : item.rarity === 'set' ? cfg.valueSetMult
            : item.rarity === 'rare' ? cfg.valueRareMult
                : item.rarity === 'magic' ? cfg.valueMagicMult
                    : item.rarity === 'superior' ? cfg.valueSuperiorMult : 1;
    let value = (base?.value || 40) * mult + (item.ilvl || 1) * cfg.valueIlvlFactor;
    for (const a of item.affixes || []) value += cfg.valueAffixBase + (a.tier || 0) * cfg.valueAffixTier;
    for (const m of item.mods || []) value += cfg.valueMod;
    if (item.runeword) value += cfg.valueRuneword;
    if (item.ethereal) value *= cfg.valueEtherealMult;
    return Math.round(value);
}

/** 只有魔法/稀有装备可以金币重铸词缀；底材与物等保持不变。 */
export function canRerollAffixes(item) {
    return !!item && (item.rarity === 'magic' || item.rarity === 'rare')
        && !!item.baseKey && !!BASE_BY_KEY[item.baseKey];
}

/** 重铸费用随物等与品阶增长：稀有约为魔法的两倍。 */
export function affixRerollCost(item) {
    if (!canRerollAffixes(item)) return 0;
    const base = 40 + Math.max(1, Math.round(Number(item.ilvl) || 1)) * 10;
    return Math.round(base * (item.rarity === 'rare' ? 2 : 1));
}

export function sellPrice(item) {
    if (!item) return 0;
    const cfg = TUNING.item;
    if (item.kind === 'rune') return Math.max(cfg.sellMaterialMin, Math.round(item.value * cfg.sellMaterialMult));
    if (item.kind === 'gem') return Math.max(cfg.sellMaterialMin, Math.round(item.value * cfg.sellMaterialMult));
    return Math.max(cfg.sellEquipMin, Math.round((item.value || 40) * cfg.sellEquipMult));
}

export function itemRarityColor(item) {
    if (!item) return RARITIES.normal.color;
    if (item.kind === 'shard') return '#e0c36a';
    if (item.runeword) return '#e0a83f';
    if (item.rarity === 'normal' && item.sockets && item.sockets.length > 0) return '#a9a9a9';
    return rarityOf(item).color;
}

export function sanitizeItem(raw) {
    if (!raw || typeof raw !== 'object' || !raw.id || !raw.kind) return null;
    if (raw.kind === 'rune') {
        const def = RUNE_BY_KEY[raw.runeKey];
        if (!def) return null;
        return Object.assign({}, raw, { name: def.name, stack: clamp(raw.stack || 1, 1, 99) });
    }
    if (raw.kind === 'gem') {
        const def = GEM_BY_KEY[raw.gemKey];
        if (!def) return null;
        return Object.assign({}, raw, { tier: clamp(raw.tier | 0, 0, 4), stack: clamp(raw.stack || 1, 1, 99) });
    }
    if (raw.kind === 'shard') {
        return {
            id: String(raw.id || `stack:${WORLDSTONE_KEY}`),
            kind: 'shard',
            name: WORLDSTONE_NAME,
            materialKey: WORLDSTONE_KEY,
            stack: Math.max(1, Math.floor(Number(raw.stack) || 1)),
            rarity: 'normal',
            value: 0,
        };
    }
    const base = BASE_BY_KEY[raw.baseKey];
    if (!base) return null;
    const item = Object.assign({}, raw);
    // 项链/戒指孔位恒为 0：旧档若误带孔位一并清空。
    if (base.kind === 'amulet' || base.kind === 'ring') {
        item.sockets = [];
        item.maxSockets = 0;
        item.socketAffix = false;
    }
    item.affixes = Array.isArray(item.affixes) ? item.affixes.filter((a) => a && a.stat && typeof a.value === 'number') : [];
    item.mods = Array.isArray(item.mods) ? item.mods.filter((a) => a && a.stat && typeof a.value === 'number') : [];
    const isWhiteBase = item.rarity === 'normal' || item.rarity === 'superior';
    item.sockets = Array.isArray(item.sockets) ? item.sockets.slice(0, 6) : [];
    item.maxSockets = clamp(item.maxSockets | 0, 0, 6);
    item.socketAffix = !!(item.socketAffix || item.affixes.some((a) => a && a.id === 'artisan_sockets'));
    // 旧档修复：蓝色及以上曾按底材容量补出多个空孔，这里收回未开孔的占位。
    if (!isWhiteBase && !item.socketAffix) {
        const hasFilled = item.sockets.some(Boolean);
        if (!hasFilled && item.sockets.length > 1) {
            item.sockets = [];
            item.maxSockets = 0;
        } else if (!hasFilled && item.sockets.length === 1) {
            item.maxSockets = 1;
        } else if (hasFilled) {
            // 已经镶进符文/宝石的旧档保留实际孔位，不再按旧容量补空孔。
            item.maxSockets = item.sockets.length;
        }
    }
    if (item.socketAffix) {
        const artisan = item.affixes.find((a) => a && a.id === 'artisan_sockets');
        const cap = Math.max(2, base.sockets || 2);
        const count = clamp(Math.round(artisan?.value) || item.sockets.length || 2, 2, cap);
        if (!item.sockets.length) item.sockets = new Array(count).fill(null);
        item.maxSockets = item.sockets.length;
    }
    item.maxSockets = Math.max(item.sockets.length, item.maxSockets);
    while (item.sockets.length < item.maxSockets) item.sockets.push(null);
    item.stack = 1;
    item.baseDamage = Array.isArray(item.baseDamage) && item.baseDamage.length === 2 ? item.baseDamage : (base.damage ? base.damage.slice() : null);
    item.baseDefense = typeof item.baseDefense === 'number' ? item.baseDefense : (base.defense || 0);
    item.speed = base.speed || 1;
    item.weaponType = base.weaponType || null;
    item.slot = base.kind === 'weapon' ? 'weapon' : base.slot;
    // 机制效果 ID 为稳定字符串；旧档携带空值或未知 ID 一律归一为 null，注册表查不到即忽略。
    item.uniqueEffectId = typeof item.uniqueEffectId === 'string' && item.uniqueEffectId.trim() ? item.uniqueEffectId.trim() : null;

    // 旧存档名称迁移：统一刷新符文、暗金与符文之语显示名，避免继续展示旧专有名称。
    item.sockets = item.sockets.map((socket) => {
        if (!socket || socket.kind !== 'rune') return socket;
        const rune = RUNE_BY_KEY[socket.key];
        return rune ? Object.assign({}, socket, { name: rune.name }) : socket;
    });
    const unique = item.uniqueKey ? UNIQUE_BY_KEY[item.uniqueKey] : null;
    if (unique) {
        item.name = unique.name;
        item.flavor = unique.flavor;
    }
    const runeword = item.runeword?.key ? RUNEWORD_BY_KEY[item.runeword.key] : null;
    if (runeword) {
        item.runeword = Object.assign({}, item.runeword, {
            name: runeword.name,
            desc: runeword.desc,
        });
        item.name = `${runeword.name} ${base.name}`;
    }
    ensureDurability(item);
    sanitizeWorldstoneItem(item);
    return item;
}

export function randomRareForLevel(rng, level, classId) {
    const min = TUNING.item.rareLevelJitterMin;
    const max = Math.max(min, TUNING.item.rareLevelJitterMax);
    const ilvl = clamp(level + rng.int(min, max), 1, 90);
    return createEquipment(rng, ilvl, rng.chance(TUNING.item.rareForLevelChance) ? 'rare' : 'magic');
}
