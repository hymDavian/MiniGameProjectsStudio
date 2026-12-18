/**
 * 世界之石碎片：掉落保底、熔炉三配方、轮回与怪物倍率。
 * 数值全部读 TUNING.worldstone，这里只放规则，不写死消耗。
 */
import { TUNING } from '../config/tuning.js';

export const WORLDSTONE_KEY = 'shard:worldstone';
export const WORLDSTONE_NAME = '世界之石碎片';

function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
}

function round(value) {
    return Math.round(Number(value) || 0);
}

export function worldstoneConfig() {
    return TUNING.worldstone;
}

export function worldstoneCycleCount(profile) {
    const cfg = worldstoneConfig();
    return clamp(round(profile?.worldstone?.cycles), 0, cfg.cycleMax);
}

export function worldstoneSkillBonus(profile) {
    const cfg = worldstoneConfig();
    return Math.round(worldstoneCycleCount(profile) * cfg.cycleSkillBonus);
}

export function worldstoneMonsterMultipliers(profile) {
    const cfg = worldstoneConfig();
    const n = worldstoneCycleCount(profile);
    return {
        hp: 1 + cfg.cycleMonsterHp * n,
        damage: 1 + cfg.cycleMonsterDamage * n,
        defense: 1 + cfg.cycleMonsterDefense * n,
    };
}

export function worldstoneDropChance(depth) {
    const cfg = worldstoneConfig();
    const d = round(depth);
    if (d < cfg.dropMinDepth) return 0;
    const chance = cfg.dropBaseChance + cfg.dropChancePerDepth * (d - cfg.dropMinDepth);
    return clamp(chance, 0, cfg.dropChanceCap);
}

export function emptyWorldstone() {
    return { cycles: 0, bestDepth: 1, dryKills: 0 };
}

/** 只在第 20 层及以上的真实 Boss 上推进保底；更浅或非 Boss 不改 dryKills。 */
export function rollWorldstoneShard(profile, monster, depth, rng) {
    if (!profile || !monster?.isBoss) return { drop: false, ignored: true };
    if (!profile.worldstone) profile.worldstone = emptyWorldstone();
    const d = round(depth);
    const cfg = worldstoneConfig();
    if (d < cfg.dropMinDepth) return { drop: false, ignored: true };
    const ws = profile.worldstone;
    const pity = Math.max(1, round(cfg.dropPityKills));
    const dry = clamp(round(ws.dryKills), 0, Math.max(0, pity - 1));
    const drop = dry >= pity - 1 || rng.chance(worldstoneDropChance(d)) === true;
    ws.dryKills = drop ? 0 : Math.min(pity - 1, dry + 1);
    return { drop, ignored: false };
}

export function resolveWorldstoneProgress(rawWorldstone, rawMaxDepth, reconciledDepth) {
    const cfg = worldstoneConfig();
    const cycles = clamp(round(rawWorldstone?.cycles), 0, cfg.cycleMax);
    const maxDepth = cycles > 0 ? rawMaxDepth : reconciledDepth;
    const pity = Math.max(1, round(cfg.dropPityKills));
    const dryKills = clamp(round(rawWorldstone?.dryKills), 0, Math.max(0, pity - 1));
    const savedBest = Math.max(0, round(rawWorldstone?.bestDepth));
    const bestDepth = cycles > 0
        ? Math.max(1, savedBest || 1, maxDepth)
        : Math.max(1, savedBest || 1, maxDepth, reconciledDepth);
    return {
        maxDepth,
        worldstone: { cycles, bestDepth, dryKills },
    };
}

export function rememberWorldstoneDepth(profile) {
    if (!profile) return;
    if (!profile.worldstone) profile.worldstone = emptyWorldstone();
    const depth = Math.max(1, round(profile.maxDepth));
    profile.worldstone.bestDepth = Math.max(round(profile.worldstone.bestDepth) || 1, depth);
}

export function challengeDeepest(profile) {
    return Math.max(1, round(profile?.maxDepth) || 1, round(profile?.worldstone?.bestDepth) || 1);
}

export function hasWorldstoneInvestment(item) {
    return !!item && ((round(item.worldstoneTier) > 0) || item.reqRemoved === true);
}

function enhanceCosts() {
    const cfg = worldstoneConfig();
    return [cfg.enhanceCost1, cfg.enhanceCost2, cfg.enhanceCost3];
}

export function worldstoneTierOf(item) {
    return clamp(round(item?.worldstoneTier), 0, 3);
}

export function enhanceCostForTier(tier) {
    const costs = enhanceCosts();
    const t = clamp(round(tier), 0, 3);
    return t >= 3 ? 0 : costs[t];
}

function snapHasStats(snap) {
    const damage = Array.isArray(snap?.damage) && snap.damage.length === 2
        && snap.damage.every((n) => Number.isFinite(Number(n)));
    return damage || round(snap?.defense) > 0;
}

function captureBase(item) {
    const damage = Array.isArray(item?.baseDamage) && item.baseDamage.length === 2
        ? [round(item.baseDamage[0]), round(item.baseDamage[1])]
        : null;
    return { damage, defense: Math.max(0, round(item?.baseDefense)) };
}

function normalizeSnap(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const damage = Array.isArray(raw.damage) && raw.damage.length === 2
        ? [round(raw.damage[0]), round(raw.damage[1])]
        : null;
    const snap = { damage, defense: Math.max(0, round(raw.defense)) };
    return snapHasStats(snap) ? snap : null;
}

function stageMultiplier(tier) {
    return worldstoneConfig().enhanceStageMult ** clamp(round(tier), 0, 3);
}

function writeScaled(item, snap, tier) {
    const mult = stageMultiplier(tier);
    if (snap.damage) {
        let min = Math.max(1, Math.round(snap.damage[0] * mult));
        let max = Math.max(2, Math.round(snap.damage[1] * mult));
        if (max < min + 1) max = min + 1;
        item.baseDamage = [min, max];
    }
    if (snap.defense > 0) item.baseDefense = Math.max(1, Math.round(snap.defense * mult));
}

export function sanitizeWorldstoneItem(item) {
    if (!item || item.kind === 'rune' || item.kind === 'gem' || item.kind === 'shard') return item;
    const rarityOk = item.rarity === 'normal' || item.rarity === 'superior';
    let tier = worldstoneTierOf(item);
    let snap = normalizeSnap(item.worldstoneBase);
    if (tier > 0 && rarityOk && !snap) snap = normalizeSnap(captureBase(item));
    if (tier > 0 && (!rarityOk || !snap)) {
        tier = 0;
        snap = null;
    }
    if (tier > 0) {
        item.worldstoneTier = tier;
        item.worldstoneBase = snap;
        writeScaled(item, snap, tier);
    } else {
        delete item.worldstoneTier;
        delete item.worldstoneBase;
    }
    if (item.reqRemoved === true) {
        item.reqRemoved = true;
        item.req = 1;
    } else {
        delete item.reqRemoved;
    }
    return item;
}

function isWhiteBase(item) {
    return !!item && (item.rarity === 'normal' || item.rarity === 'superior') && !item.runeword;
}

function hasBaseCombat(item) {
    const damage = Array.isArray(item?.baseDamage) && item.baseDamage.length === 2;
    return damage || round(item?.baseDefense) > 0;
}

export function enhanceBlockReason(item) {
    if (!item) return '当前放入的物品不构成有效配方';
    if (item.runeword) return '符文之语装备无法进行世界之石强化';
    if (item.rarity !== 'normal' && item.rarity !== 'superior') return '魔法及以上品质装备无法进行世界之石强化';
    if (!hasBaseCombat(item)) return '该装备没有可翻倍的基础伤害/防御';
    if (worldstoneTierOf(item) >= 3) return '该装备已达到世界之石强化上限 +3';
    return '';
}

export function unbindBlockReason(item) {
    if (!item) return '当前放入的物品不构成有效配方';
    if (item.reqRemoved === true) return '该装备已解除等级需求';
    if (round(item.req || 1) <= 1) return '该装备已无等级需求';
    return '';
}

export function cycleBlockReason(profile, area) {
    const cfg = worldstoneConfig();
    if (area !== 'camp') return '世界轮回需要在营地的秘法熔炉中进行';
    if (round(profile?.maxDepth) < cfg.cycleMinDepth) return `本轮需先解锁到第 ${cfg.cycleMinDepth} 层`;
    if (worldstoneCycleCount(profile) >= cfg.cycleMax) return `世界之石已达轮回上限（${cfg.cycleMax} 阶）`;
    return '';
}

function formatMult(mult) {
    return Number.isInteger(mult) ? String(mult) : String(Math.round(mult * 100) / 100);
}

export function worldstoneStatSuffix(item, kind) {
    const tier = worldstoneTierOf(item);
    const snap = normalizeSnap(item?.worldstoneBase);
    if (tier <= 0 || !snap) return '';
    const mult = formatMult(stageMultiplier(tier));
    if (kind === 'damage' && snap.damage) return `（基础 ${snap.damage[0]}-${snap.damage[1]} ×${mult}）`;
    if (kind === 'defense' && snap.defense > 0) return `（基础 ${snap.defense} ×${mult}）`;
    return '';
}

function previewScaled(item, tier) {
    const snap = normalizeSnap(item.worldstoneBase) || captureBase(item);
    const scratch = {
        baseDamage: item.baseDamage ? item.baseDamage.slice() : null,
        baseDefense: item.baseDefense || 0,
    };
    writeScaled(scratch, snap, tier);
    return scratch;
}

function statPair(item, scaled) {
    if (item.baseDamage) {
        return {
            label: '基础伤害',
            before: `${item.baseDamage[0]}-${item.baseDamage[1]}`,
            after: `${scaled.baseDamage[0]}-${scaled.baseDamage[1]}`,
        };
    }
    return {
        label: '基础防御',
        before: String(item.baseDefense || 0),
        after: String(scaled.baseDefense || 0),
    };
}

function invalidRecipe(type, name, reason, items) {
    return { type, name, desc: reason, reason, valid: false, items, keepItem: true };
}

/**
 * 只在格数刚好时命中：强化 1/2/4、解缚 3、轮回 7。
 * 件数对但装备不合格时返回具体原因；数量不对返回 null，交给熔炉显示不匹配。
 */
export function matchWorldstoneRecipe(profile, items, area = '') {
    const shards = items.filter((item) => item?.kind === 'shard');
    const equips = items.filter((item) => item && item.kind !== 'gem' && item.kind !== 'rune' && item.kind !== 'shard');
    if (shards.length + equips.length !== items.length) return null;
    const cfg = worldstoneConfig();
    if (equips.length === 0 && shards.length === cfg.cycleCost) {
        const reason = cycleBlockReason(profile, area);
        const next = worldstoneCycleCount(profile) + 1;
        const bonus = Math.round(cfg.cycleSkillBonus * next);
        const hp = Math.round(cfg.cycleMonsterHp * next * 100);
        const damage = Math.round(cfg.cycleMonsterDamage * next * 100);
        const defense = Math.round(cfg.cycleMonsterDefense * next * 100);
        if (reason) return invalidRecipe('worldstoneCycle', '世界轮回', reason, items);
        return {
            type: 'worldstoneCycle',
            name: '世界轮回',
            desc: `当前最深 ${profile?.maxDepth || 1} 层 → 1 层；升至 ${next} 阶，全技能额外 +${bonus}；怪物生命 +${hp}%、伤害 +${damage}%、防御 +${defense}%（消耗 ${cfg.cycleCost} 枚，占 7/7 格）`,
            valid: true,
            items,
            keepItem: false,
            cost: cfg.cycleCost,
        };
    }
    if (equips.length !== 1) return null;
    const item = equips[0];
    const costs = enhanceCosts();
    const tier = worldstoneTierOf(item);
    const nextCost = enhanceCostForTier(tier);
    const eligible = isWhiteBase(item) && hasBaseCombat(item) && tier < 3;
    if (eligible && shards.length === nextCost && nextCost > 0) {
        const nextTier = tier + 1;
        const scaled = previewScaled(item, nextTier);
        const pair = statPair(item, scaled);
        return {
            type: 'worldstoneEnhance',
            name: `世界之石强化 +${nextTier}`,
            desc: `${item.name} ${pair.label} ${pair.before} → ${pair.after}（消耗 ${nextCost} 枚世界之石碎片，占 ${items.length}/7 格）`,
            valid: true,
            items,
            keepItem: true,
            cost: nextCost,
            nextTier,
        };
    }
    if (shards.length === cfg.levelReqCost) {
        const reason = unbindBlockReason(item);
        if (reason) return invalidRecipe('worldstoneUnbind', '世界之石解缚', reason, items);
        return {
            type: 'worldstoneUnbind',
            name: '世界之石解缚',
            desc: `移除「${item.name}」的等级需求（${item.req} → 1，消耗 ${cfg.levelReqCost} 枚世界之石碎片，占 ${items.length}/7 格）`,
            valid: true,
            items,
            keepItem: true,
            cost: cfg.levelReqCost,
        };
    }
    if (!eligible && costs.includes(shards.length)) {
        return invalidRecipe('worldstoneEnhance', '世界之石强化', enhanceBlockReason(item), items);
    }
    return null;
}

export function applyWorldstoneEnhance(item) {
    const tier = worldstoneTierOf(item);
    if (tier <= 0 || !normalizeSnap(item.worldstoneBase)) item.worldstoneBase = captureBase(item);
    item.worldstoneTier = tier + 1;
    writeScaled(item, item.worldstoneBase, item.worldstoneTier);
    return item;
}

export function applyWorldstoneUnbind(item) {
    item.req = 1;
    item.reqRemoved = true;
    return item;
}
