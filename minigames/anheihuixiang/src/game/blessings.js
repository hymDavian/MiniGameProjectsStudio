/**
 * 暗黑回响 · 回响祝福运行时
 *
 * 只暴露稳定访问器：抽取、获取、升级、重随、快照、查询、触发与清理。
 * 所有随机都走运行时自己的 rng，不扰动地图/怪物/掉落的原有随机序列。
 */

import { createRng, hashString, makeSeed } from './rng.js';
import { TUNING } from '../config/tuning.js';
import { CLASSES } from './data/classes.js';
import {
    BLESSINGS, BLESSING_BY_ID, BLESSING_ATOMS, BLESSING_DEFAULTS, BLESSING_TAGS,
    BLESSING_RARITIES, BLESSING_RARITY_WEIGHTS, BLESSING_RARITY_ORDER,
    atomText, blessingAtomTexts, blessingRarity,
} from './data/blessings.js';

function finite(value, fallback) {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
}

function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
}

export function blessingConfig() {
    const t = TUNING?.blessing || {};
    const d = BLESSING_DEFAULTS;
    return {
        initialChoices: clamp(Math.round(finite(t.initialChoices, d.initialChoices)), 1, 5),
        freeRerolls: clamp(Math.round(finite(t.freeRerolls, d.freeRerolls)), 0, 5),
        adRerolls: clamp(Math.round(finite(t.adRerolls, d.adRerolls)), 0, 5),
        adRerollsPerRun: clamp(Math.round(finite(t.adRerollsPerRun, d.adRerollsPerRun)), 0, 30),
        extraAdPerRun: clamp(Math.round(finite(t.extraAdPerRun, d.extraAdPerRun)), 0, 3),
        extraEmberPerRun: clamp(Math.round(finite(t.extraEmberPerRun, d.extraEmberPerRun)), 0, 3),
        extraEmberCost: clamp(Math.round(finite(t.extraEmberCost, d.extraEmberCost)), 0, 9999),
        maxBlessings: clamp(Math.round(finite(t.maxBlessings, d.maxBlessings)), 1, 20),
        maxRank: clamp(Math.round(finite(t.maxRank, d.maxRank)), 1, 5),
        shrineChance: clamp(finite(t.shrineChance, d.shrineChance), 0, 1),
        shrineChanceHighDepth: clamp(finite(t.shrineChanceHighDepth, d.shrineChanceHighDepth), 0, 1),
        secondShrineChance: clamp(finite(t.secondShrineChance, d.secondShrineChance), 0, 1),
        shrineFirstFloorGuaranteed: t.shrineFirstFloorGuaranteed !== false,
        carryVitalsBetweenFloors: t.carryVitalsBetweenFloors !== false,
        adDailyLimit: clamp(Math.round(finite(t.adDailyLimit, d.adDailyLimit)), 0, 30),
        extraEmberProduct: typeof t.extraEmberProduct === 'string' && t.extraEmberProduct
            ? t.extraEmberProduct : d.extraEmberProduct,
    };
}

function newStats() {
    return { acquired: 0, upgraded: 0, rerolls: 0, adRerolls: 0, extraAd: 0, extraEmber: 0, shrines: 0, staleDraws: 0 };
}

export function createBlessingRuntime({ seed, depth = 1, classId = '' } = {}) {
    const safeSeed = (Number(seed) >>> 0) || hashString(`blessing|${makeSeed()}|${depth}`);
    return {
        version: 1,
        seed: safeSeed,
        rng: createRng(safeSeed),
        depth: Math.max(1, Math.round(Number(depth) || 1)),
        classId: String(classId || ''),
        clockMs: 0,
        drawSeq: 0,
        instances: [],
        stats: newStats(),
        revision: 0,
        snapshot: {
            statMods: [], queries: {}, flags: {}, conditional: [], procs: {
                onKill: [], onHurt: [], onTick: [], onCast: [],
            }, tags: {}, resonances: [], list: [], count: 0, revision: 0,
        },
    };
}

function addAccumulated(bucket, key, value, mode) {
    if (!Number.isFinite(value)) return;
    if (mode === 'max') bucket[key] = Math.max(bucket[key] === undefined ? -Infinity : bucket[key], value);
    else bucket[key] = (bucket[key] || 0) + value;
}

function capped(key, value) {
    const meta = BLESSING_ATOMS[key];
    const cap = meta && Number.isFinite(meta.cap) ? meta.cap : Infinity;
    return Math.min(value, cap);
}

/**
 * 每次实例变化后从祝福实例全量重算；不在 refreshStats 里追加。
 * 属性原子汇总为 statMods，非属性原子进入 queries；触发原子单列。
 */
export function recomputeBlessings(runtime) {
    const snapshot = {
        statMods: [], queries: {}, flags: {}, conditional: [], procs: {
            onKill: [], onHurt: [], onTick: [], onCast: [],
        }, tags: {}, resonances: [], list: [], count: runtime.instances.length, revision: runtime.revision,
    };
    const raw = {};
    const tagCounts = {};
    const procBuckets = { onKill: 'onKill', onHurt: 'onHurt', onTick: 'onTick', onCast: 'onCast' };

    const consume = (key, value, meta, instanceIndex, atomIndex) => {
        const def = BLESSING_ATOMS[key];
        if (!def) return;
        if (key.startsWith('proc.')) {
            const bucket = procBuckets[key.slice(5)];
            if (bucket) {
                snapshot.procs[bucket].push({
                    key,
                    effect: meta?.effect || '',
                    value,
                    chance: meta?.chance === true,
                    cooldownMs: Math.max(0, finite(meta?.cooldownMs, 0)),
                    intervalMs: Math.max(0, finite(meta?.intervalMs, 0)),
                    radius: Math.max(0, finite(meta?.radius, 0)),
                    element: meta?.element || '',
                    instanceIndex,
                    atomIndex,
                });
            }
            return;
        }
        if (meta?.when) {
            snapshot.conditional.push({ key, value, when: meta.when, instanceIndex, atomIndex });
            return;
        }
        addAccumulated(raw, key, value, def.mode);
    };

    runtime.instances.forEach((inst, instanceIndex) => {
        for (const tag of inst.tags || []) {
            if (!tagCounts[tag]) tagCounts[tag] = new Set();
            tagCounts[tag].add(inst.id);
        }
        (inst.atoms || []).forEach((a, atomIndex) => {
            const value = (Number(a.value) || 0) + (Number(a.perRank) || 0) * Math.max(0, inst.rank - 1);
            consume(a.key, value, a, instanceIndex, atomIndex);
        });
    });

    // 标签共鸣：3/6 个不同祝福；共鸣原子与普通祝福走同一套汇总。
    const resonances = [];
    for (const [tagId, set] of Object.entries(tagCounts)) {
        const tag = BLESSING_TAGS[tagId];
        if (!tag) continue;
        const count = set.size;
        let tier = 0;
        for (let i = 0; i < tag.tiers.length; i++) {
            if (count >= tag.tiers[i].count) tier = i + 1;
        }
        snapshot.tags[tagId] = { id: tagId, name: tag.name, color: tag.color, count, tier };
        if (tier > 0) {
            const active = tag.tiers[tier - 1];
            for (const a of active.atoms || []) consume(a.key, Number(a.value) || 0, a, -1, -1);
            resonances.push({ id: tagId, name: tag.name, color: tag.color, count, tier, next: tag.tiers[tier]?.count || 0 });
        }
    }

    for (const [key, value] of Object.entries(raw)) {
        const def = BLESSING_ATOMS[key];
        if (!def) continue;
        const finalValue = capped(key, value);
        if (def.stat) snapshot.statMods.push({ stat: def.stat, value: finalValue, atom: key });
        else snapshot.queries[key] = finalValue;
        if (key === 'vital.deathPrevent' && finalValue >= 1) snapshot.flags.deathPrevent = true;
        if (key === 'element.status' && finalValue >= 1) snapshot.flags.elementStatus = true;
        if (key === 'element.convert' && finalValue > 0) snapshot.flags.elementConvert = true;
    }
    snapshot.resonances = resonances;
    snapshot.list = runtime.instances.map((inst) => ({
        uid: inst.uid,
        id: inst.id,
        name: inst.name,
        rarity: inst.rarity,
        rarityName: blessingRarity(inst.rarity).name,
        color: blessingRarity(inst.rarity).color,
        tags: (inst.tags || []).map((id) => ({ id, name: BLESSING_TAGS[id]?.name || id, color: BLESSING_TAGS[id]?.color || '#9a9486' })),
        rank: inst.rank,
        maxRank: blessingConfig().maxRank,
        source: inst.source,
        acquiredDepth: inst.acquiredDepth,
        atoms: blessingAtomTexts(BLESSING_BY_ID[inst.id], inst.rank),
    }));
    runtime.snapshot = snapshot;
    runtime.revision++;
    return snapshot;
}

export function blessingSnapshot(runtime) {
    if (!runtime) {
        return {
            count: 0, list: [], tags: {}, resonances: [], statMods: [], queries: {}, flags: {},
            stats: newStats(), revision: 0,
        };
    }
    if (!runtime.snapshot || runtime.snapshot.revision !== runtime.revision) recomputeBlessings(runtime);
    return {
        count: runtime.snapshot.count,
        list: runtime.snapshot.list,
        tags: runtime.snapshot.tags,
        resonances: runtime.snapshot.resonances,
        statMods: runtime.snapshot.statMods,
        queries: runtime.snapshot.queries,
        flags: runtime.snapshot.flags,
        stats: { ...runtime.stats },
        revision: runtime.revision,
    };
}

export function blessingStatMods(runtime) {
    if (!runtime) return [];
    if (!runtime.snapshot || runtime.snapshot.revision !== runtime.revision) recomputeBlessings(runtime);
    return runtime.snapshot.statMods;
}

function whenMatches(when, ctx = {}) {
    if (!when) return true;
    if (when.hpBelow !== undefined && !(finite(ctx.hpRatio, 1) < Number(when.hpBelow))) return false;
    if (when.targetElite === true && !(ctx.target?.isElite || ctx.target?.isBoss || ctx.target?.isChampion)) return false;
    if (when.depthAtLeast !== undefined && !(finite(ctx.depth, 0) >= Number(when.depthAtLeast))) return false;
    return true;
}

/** 读取原子数值；条件原子在真实上下文里求值。 */
export function blessingQuery(runtime, key, ctx = {}) {
    if (!runtime) return 0;
    if (!runtime.snapshot || runtime.snapshot.revision !== runtime.revision) recomputeBlessings(runtime);
    let total = runtime.snapshot.queries[key] || 0;
    for (const entry of runtime.snapshot.conditional) {
        if (entry.key !== key) continue;
        if (whenMatches(entry.when, ctx)) total += entry.value;
    }
    const def = BLESSING_ATOMS[key];
    const cap = def && Number.isFinite(def.cap) ? def.cap : Infinity;
    return Math.min(total, cap);
}

export function blessingHas(runtime, key) {
    if (!runtime) return false;
    if (!runtime.snapshot || runtime.snapshot.revision !== runtime.revision) recomputeBlessings(runtime);
    return runtime.snapshot.flags[key] === true;
}

function makeOption(def, rank, kind, currentRank, rng) {
    const rarity = blessingRarity(def.rarity);
    return {
        uid: `opt_${def.id}_${kind}_${rank}_${Math.floor(rng.next() * 1e6).toString(36)}`,
        id: def.id,
        kind,
        name: def.name,
        rarity: def.rarity,
        rarityName: rarity.name,
        color: rarity.color,
        tags: (def.tags || []).map((id) => ({ id, name: BLESSING_TAGS[id]?.name || id, color: BLESSING_TAGS[id]?.color || '#9a9486' })),
        rank,
        currentRank,
        maxRank: blessingConfig().maxRank,
        atoms: blessingAtomTexts(def, rank),
        flavor: def.flavor || '',
    };
}

function fallbackOption(rng) {
    return {
        uid: `opt_fallback_${Math.floor(rng.next() * 1e6).toString(36)}`,
        id: 'fallback',
        kind: 'fallback',
        name: '余烬回响',
        rarity: 'common',
        rarityName: '补偿',
        color: '#f2d45c',
        tags: [],
        rank: 1,
        currentRank: 0,
        maxRank: 1,
        atoms: ['+50 金币'],
        flavor: '没有可用的祝福时，余烬会留下一点补偿。',
    };
}

function rarityWeights(depth) {
    const table = depth <= 2 ? BLESSING_RARITY_WEIGHTS.early
        : depth <= 5 ? BLESSING_RARITY_WEIGHTS.mid
            : BLESSING_RARITY_WEIGHTS.late;
    return { ...table };
}

function pickRarity(rng, depth) {
    const weights = rarityWeights(depth);
    let total = 0;
    for (const key of Object.keys(weights)) total += Math.max(0, weights[key]);
    if (total <= 0) return 'common';
    let roll = rng.next() * total;
    for (const key of Object.keys(weights)) {
        roll -= Math.max(0, weights[key]);
        if (roll <= 0) return key;
    }
    return 'common';
}

/**
 * 职业池过滤：候选 = 通用祝福池 ∪ 当前职业祝福池。
 * 未写 classes 的祝福视为通用；跨职业祝福可写多个职业 id。
 */
export function blessingEligibleForClass(def, classId) {
    if (!def || !Array.isArray(def.classes)) return true;
    if (!def.classes.length) return true;
    return !!classId && def.classes.includes(classId);
}

function classCoreTags(classId) {
    const cls = CLASSES.find((c) => c.id === classId);
    return Array.isArray(cls?.tags) ? cls.tags : [];
}

/** 祝福是否与当前职业相关：职业专属池天然相关；通用池按标签与职业核心标签取交集。 */
export function blessingMatchesClass(def, classId) {
    if (!def) return false;
    if (!classId) return true;
    if (Array.isArray(def.classes) && def.classes.length) return def.classes.includes(classId);
    const core = classCoreTags(classId);
    if (!core.length) return true;
    return (def.tags || []).some((t) => core.includes(t));
}

/** 连续未出核心标签时的提权：每多缺一轮，相关候选权重多抬一档，封顶 staleBoostMax。 */
function matchBoost(stale) {
    const step = finite(TUNING?.blessing?.tagMatchBoostPerMiss, 0.25);
    const max = finite(TUNING?.blessing?.tagMatchBoostMax, 3);
    return 1 + step * Math.min(Math.max(0, Number(stale) || 0), max);
}

function poolForClass(classId) {
    if (!classId) return BLESSINGS;
    return BLESSINGS.filter((def) => blessingEligibleForClass(def, classId));
}

function pickNewDef(rng, depth, used, owned, maxRank, classId, stale = 0) {
    const weights = rarityWeights(depth);
    const poolAll = poolForClass(classId);
    const boost = matchBoost(stale);
    const weightOf = (def) => (blessingMatchesClass(def, classId) ? boost : 1);
    for (let attempt = 0; attempt < 24; attempt++) {
        const rarity = pickRarity(rng, depth);
        if (!(weights[rarity] > 0)) continue;
        const pool = poolAll.filter((def) => def.rarity === rarity
            && !used.has(def.id) && !owned.has(def.id));
        if (pool.length) return rng.weighted(pool, weightOf);
    }
    const any = poolAll.filter((def) => !used.has(def.id) && !owned.has(def.id) && def.rarity !== 'curse');
    return any.length ? rng.weighted(any, weightOf) : null;
}

/**
 * 抽取候选。runtime 为空时用于营地初始选择（没有已拥有祝福）。
 * 同层不会重复同一祝福；槽满/全满时转为升级或补偿。
 */
export function drawBlessingOptions(runtime, options = {}) {
    const cfg = blessingConfig();
    const count = clamp(Math.round(finite(options.count, cfg.initialChoices)), 1, 5);
    const source = options.source === 'camp' ? 'camp' : 'shrine';
    const depth = Math.max(1, Math.round(finite(options.depth, runtime?.depth || 1)));
    // 职业上下文：候选池只取 通用 ∪ 当前职业；未传 classId 时回退全量（兼容旧调用）。
    const classId = typeof options.classId === 'string' ? options.classId : '';
    const classPool = poolForClass(classId);
    let rng = runtime?.rng;
    if (!rng) {
        // 同一个草稿的 rngSeed 固定，但每次重随必须推进 drawSeq，否则会重复同一组候选。
        const baseSeed = options.seed !== undefined ? (Number(options.seed) >>> 0) : makeSeed();
        const seed = hashString(`blessing-draft|${baseSeed}|${depth}|${options.drawSeq || 0}`);
        rng = createRng(seed || 1);
    }
    const instances = runtime?.instances || [];
    const owned = new Map(instances.map((inst) => [inst.id, inst]));
    const stale = Math.max(0, Number(runtime?.stats?.staleDraws) || 0);
    const used = new Set();
    const excluded = new Set(Array.isArray(options.excludeIds) ? options.excludeIds : []);
    for (const id of excluded) used.add(id);
    const optionsOut = [];
    const forceUpgrade = options.forceUpgrade === true || instances.length >= cfg.maxBlessings;
    const upgradePool = instances.filter((inst) => inst.rank < cfg.maxRank);
    let wantUpgrade = forceUpgrade;

    const pushUpgrade = () => {
        const available = upgradePool.filter((inst) => !used.has(`up:${inst.id}`));
        if (!available.length) return false;
        const inst = rng.pick(available);
        used.add(`up:${inst.id}`);
        optionsOut.push(makeOption(BLESSING_BY_ID[inst.id], inst.rank + 1, 'upgrade', inst.rank, rng));
        return true;
    };

    if (!forceUpgrade && instances.length >= 3 && rng.chance(0.4)) wantUpgrade = true;
    if (wantUpgrade && pushUpgrade()) {
        // 只插入一张升级卡，其余仍由新祝福或升级补满。
    }

    while (optionsOut.length < count) {
        if (forceUpgrade) {
            if (!pushUpgrade()) break;
            continue;
        }
        const def = pickNewDef(rng, depth, used, owned, cfg.maxRank, classId, stale);
        if (!def || excluded.has(def.id)) {
            if (!pushUpgrade()) break;
            continue;
        }
        used.add(def.id);
        optionsOut.push(makeOption(def, 1, 'new', 0, rng));
    }
    while (optionsOut.length < count && pushUpgrade()) { /* 补升级卡 */ }
    while (optionsOut.length < count) optionsOut.push(fallbackOption(rng));

    // 首层初始选择保证至少一个普通祝福，避免新玩家开局只有高风险组合。
    if (source === 'camp' && depth <= 1 && optionsOut.length
        && !optionsOut.some((opt) => opt.kind === 'new' && opt.rarity === 'common')) {
        const commons = classPool.filter((def) => def.rarity === 'common'
            && !used.has(def.id) && !owned.has(def.id));
        if (commons.length) {
            const def = rng.pick(commons);
            optionsOut[0] = makeOption(def, 1, 'new', 0, rng);
        }
    }
    // 角色首次远征：至少一张稀有及以上候选，让第一局的构筑选择有明确高光。
    // 上一步的普通祝福仍保留，不把新手直接推入全高风险组合。
    const guarantee = typeof options.guaranteeRarity === 'string' ? options.guaranteeRarity : '';
    const minIndex = BLESSING_RARITY_ORDER.indexOf(guarantee);
    if (guarantee && minIndex >= 0) {
        const strong = optionsOut.some((opt) => opt.kind === 'new'
            && opt.rarity !== 'curse'
            && BLESSING_RARITY_ORDER.indexOf(opt.rarity) >= minIndex);
        if (!strong) {
            const pool = classPool.filter((def) => def.rarity !== 'curse'
                && BLESSING_RARITY_ORDER.indexOf(def.rarity) >= minIndex
                && !used.has(def.id) && !owned.has(def.id));
            if (pool.length) {
                const def = rng.pick(pool);
                // 优先替换非普通卡；只有全部是普通时才替换第二张，保留保底普通。
                const replaceIndex = optionsOut.findIndex((opt) => !(opt.kind === 'new' && opt.rarity === 'common'));
                const index = replaceIndex >= 0 ? replaceIndex : (optionsOut.length > 1 ? 1 : 0);
                optionsOut[index] = makeOption(def, 1, 'new', 0, rng);
            }
        }
    }
    // 保底：候选至少一张与当前职业标签相关；连续未出时已在权重上提权，这里再兜底替换。
    const relatedDef = (def) => blessingMatchesClass(def, classId);
    const hasRelated = optionsOut.some((opt) => opt.kind === 'new' && relatedDef(BLESSING_BY_ID[opt.id]));
    if (!hasRelated) {
        const relatedPool = classPool.filter((def) => def.rarity !== 'curse'
            && !used.has(def.id) && !owned.has(def.id) && relatedDef(def));
        if (relatedPool.length) {
            const def = rng.pick(relatedPool);
            const replaceIndex = optionsOut.findIndex((opt) => opt.kind !== 'new' || !relatedDef(BLESSING_BY_ID[opt.id]));
            const index = replaceIndex >= 0 ? replaceIndex : (optionsOut.length > 1 ? 1 : 0);
            optionsOut[index] = makeOption(def, 1, 'new', 0, rng);
        }
    }
    return optionsOut.slice(0, count);
}

/** 额外祝福：只抽 1 个，排除当前草稿已出现的 ID。 */
export function drawExtraBlessing(runtime, options = {}) {
    const list = drawBlessingOptions(runtime, Object.assign({}, options, { count: 1 }));
    return list[0] || fallbackOption(runtime?.rng || createRng(1));
}

/** 获取或升级；返回是否为新发现，供图鉴使用。 */
export function acquireBlessing(runtime, option, opts = {}) {
    if (!runtime || !option) return { ok: false, reason: 'invalid' };
    const cfg = blessingConfig();
    if (option.kind === 'fallback') {
        runtime.stats.acquired++;
        recomputeBlessings(runtime);
        return { ok: true, fallback: true, gold: 50, name: option.name };
    }
    const def = BLESSING_BY_ID[option.id];
    if (!def) return { ok: false, reason: 'unknown_blessing' };
    const existing = runtime.instances.find((inst) => inst.id === def.id);
    if (existing) {
        if (existing.rank >= cfg.maxRank) {
            return { ok: false, reason: 'max_rank', fallback: true, gold: 50 };
        }
        existing.rank = Math.min(cfg.maxRank, existing.rank + 1);
        runtime.stats.upgraded++;
        recomputeBlessings(runtime);
        return {
            ok: true,
            upgraded: true,
            newDiscovery: false,
            id: def.id,
            name: def.name,
            rank: existing.rank,
            rarity: def.rarity,
            tags: def.tags,
        };
    }
    if (runtime.instances.length >= cfg.maxBlessings) {
        return { ok: false, reason: 'slots_full', fallback: true, gold: 50 };
    }
    const rank = clamp(Math.round(finite(option.rank, 1)), 1, cfg.maxRank);
    runtime.instances.push({
        uid: option.uid || `inst_${def.id}_${runtime.instances.length}`,
        id: def.id,
        name: def.name,
        rarity: def.rarity,
        tags: (def.tags || []).slice(),
        rank,
        source: opts.source || 'shrine',
        acquiredDepth: Math.max(1, Math.round(finite(opts.depth, runtime.depth))),
        atoms: (def.atoms || []).map((a) => ({ ...a })),
        timers: {},
    });
    runtime.stats.acquired++;
    // 核心标签匹配则清零连续未出计数，否则累加供后续抽卡提权。
    const match = blessingMatchesClass(def, runtime.classId || opts.classId || '');
    runtime.stats.staleDraws = match ? 0 : Math.min(99, (runtime.stats.staleDraws || 0) + 1);
    recomputeBlessings(runtime);
    return {
        ok: true,
        upgraded: false,
        newDiscovery: true,
        id: def.id,
        name: def.name,
        rank,
        rarity: def.rarity,
        tags: def.tags,
        color: blessingRarity(def.rarity).color,
    };
}

export function markBlessingShrine(runtime) {
    if (runtime) runtime.stats.shrines++;
}

export function noteBlessingReroll(runtime, kind = 'free') {
    if (!runtime) return;
    if (kind === 'ad') {
        runtime.stats.adRerolls++;
        runtime.stats.rerolls++;
    } else {
        runtime.stats.rerolls++;
    }
}

export function noteBlessingExtra(runtime, kind = 'ad') {
    if (!runtime) return;
    if (kind === 'ember') runtime.stats.extraEmber++;
    else runtime.stats.extraAd++;
}

export function blessingRerollTotal(runtime) {
    const cfg = blessingConfig();
    const extra = runtime ? Math.floor(blessingQuery(runtime, 'meta.reroll')) : 0;
    return cfg.freeRerolls + Math.max(0, extra);
}

export function collectBlessingProcs(runtime, event, now = 0) {
    if (!runtime) return [];
    if (!runtime.snapshot || runtime.snapshot.revision !== runtime.revision) recomputeBlessings(runtime);
    const bucket = runtime.snapshot.procs[event] || [];
    const out = [];
    for (const proc of bucket) {
        const inst = runtime.instances[proc.instanceIndex];
        if (!inst) continue;
        // 冷却键用稳定原子键，不依赖 atoms 数组顺序，避免数据调整顺序后串档。
        const key = `t${proc.key}`;
        const nextAt = Number(inst.timers?.[key] || 0);
        if (now < nextAt) continue;
        out.push({ ...proc, timerKey: key });
    }
    return out;
}

export function markBlessingProc(runtime, proc, now = 0) {
    if (!runtime || !proc) return;
    const inst = runtime.instances[proc.instanceIndex];
    if (!inst || !proc.timerKey) return;
    if (!inst.timers) inst.timers = {};
    const cooldown = Math.max(0, Number(proc.cooldownMs) || 0);
    inst.timers[proc.timerKey] = now + cooldown;
}

/** 只在可战斗状态由 world 调用；返回本帧到期的周期效果。 */
export function tickBlessings(runtime, dtMs, now = 0) {
    if (!runtime) return [];
    runtime.clockMs += Math.max(0, finite(dtMs, 0));
    if (!runtime.snapshot || runtime.snapshot.revision !== runtime.revision) recomputeBlessings(runtime);
    const out = [];
    for (const proc of runtime.snapshot.procs.onTick || []) {
        const inst = runtime.instances[proc.instanceIndex];
        if (!inst) continue;
        const key = `t${proc.key}`;
        if (!inst.timers) inst.timers = {};
        const nextAt = Number(inst.timers[key] || 0);
        if (now < nextAt) continue;
        inst.timers[key] = now + Math.max(1000, proc.intervalMs || 10000);
        out.push({ ...proc, timerKey: key });
    }
    return out;
}

/** 快照先由调用方保存；这里负责清空实例与所有计时。 */
export function releaseBlessings(runtime, reason = '') {
    if (!runtime) return;
    runtime.instances = [];
    runtime.stats = newStats();
    runtime.released = reason;
    recomputeBlessings(runtime);
}

export function blessingOptionById(runtime, id) {
    if (!runtime) return null;
    const inst = runtime.instances.find((entry) => entry.id === id);
    if (!inst) return null;
    const def = BLESSING_BY_ID[id];
    return makeOption(def, inst.rank, 'owned', inst.rank, runtime.rng);
}

export function blessingAtomSummary(runtime) {
    if (!runtime) return '';
    const snap = blessingSnapshot(runtime);
    return snap.list.map((entry) => `${entry.name} ${'I'.repeat(entry.rank)}`).join(' · ');
}

/**
 * 层间检查点只保存可还原的运行时状态：实例、等级、来源层与计时。
 * 不序列化 rng 函数；恢复后由同一 seed 重建随机流，影响仅限后续神殿抽取。
 */
export function serializeBlessingRuntime(runtime) {
    if (!runtime) return null;
    const stats = {};
    for (const [key, value] of Object.entries(runtime.stats || {})) {
        const n = Math.round(Number(value) || 0);
        stats[key] = Math.max(0, n);
    }
    return {
        version: 1,
        seed: Number(runtime.seed) >>> 0,
        depth: Math.max(1, Math.round(Number(runtime.depth) || 1)),
        classId: String(runtime.classId || ''),
        clockMs: Math.max(0, Math.round(Number(runtime.clockMs) || 0)),
        stats,
        instances: (runtime.instances || []).map((inst) => ({
            uid: String(inst.uid || ''),
            id: String(inst.id || ''),
            rank: Math.max(1, Math.round(Number(inst.rank) || 1)),
            source: String(inst.source || 'checkpoint'),
            acquiredDepth: Math.max(1, Math.round(Number(inst.acquiredDepth) || 1)),
            timers: Object.fromEntries(Object.entries(inst.timers || {})
                .filter(([, value]) => Number.isFinite(Number(value)))
                .map(([key, value]) => [key, Math.max(0, Math.round(Number(value)))])),
        })),
    };
}

/** 读取检查点时不允许未知祝福或旧等级破坏运行；无效项直接跳过。 */
export function restoreBlessingRuntime(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const cfg = blessingConfig();
    const depth = Math.max(1, Math.round(Number(raw.depth) || 1));
    const seed = Number(raw.seed) >>> 0;
    const runtime = createBlessingRuntime({ seed: seed || undefined, depth });
    runtime.seed = seed || runtime.seed;
    runtime.classId = String(raw.classId || '');
    runtime.clockMs = Math.max(0, Math.round(Number(raw.clockMs) || 0));
    const stats = newStats();
    for (const key of Object.keys(stats)) {
        stats[key] = Math.max(0, Math.round(Number(raw.stats?.[key]) || 0));
    }
    runtime.stats = stats;
    const instances = [];
    for (const entry of Array.isArray(raw.instances) ? raw.instances : []) {
        const def = BLESSING_BY_ID[entry?.id];
        if (!def) continue;
        const rank = clamp(Math.round(Number(entry.rank) || 1), 1, cfg.maxRank);
        const timers = {};
        for (const [key, value] of Object.entries(entry.timers || {})) {
            if (!Number.isFinite(Number(value))) continue;
            timers[key] = Math.max(0, Math.round(Number(value)));
        }
        instances.push({
            uid: String(entry.uid || `inst_${def.id}_${instances.length}`),
            id: def.id,
            name: def.name,
            rarity: def.rarity,
            tags: (def.tags || []).slice(),
            rank,
            source: String(entry.source || 'checkpoint'),
            acquiredDepth: Math.max(1, Math.round(Number(entry.acquiredDepth) || depth)),
            atoms: (def.atoms || []).map((atom) => ({ ...atom })),
            timers,
        });
    }
    runtime.instances = instances;
    recomputeBlessings(runtime);
    return runtime;
}

export { atomText, blessingRarity };
