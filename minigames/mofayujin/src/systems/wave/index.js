// @ts-check
import { keyedRng, weighted, clone, clamp } from '../shared/index.js';

export const hasAffix = (run, id) => run.affixes.some(value => (value.id || value) === id);
export function enemyDefinitions(catalog) {
    const list = catalog.balance.enemies;
    return Array.isArray(list) ? list : Object.entries(list || {}).map(([kind, entry]) => ({ kind, ...entry }));
}
function rosterFor(run, catalog) {
    const point = catalog.points.find(item => item.id === run.pointId);
    const definitions = enemyDefinitions(catalog);
    return (point.roster || point.enemies || []).map(entry => {
        const kind = typeof entry === 'string' ? entry : entry.kind || entry.id;
        const definition = definitions.find(item => (item.kind || item.id) === kind);
        return definition ? { ...definition, id: kind, kind, weight: entry.weight || 10 } : null;
    }).filter(Boolean).sort((a, b) => a.kind < b.kind ? -1 : 1);
}
function fillBudget(target, roster, rng, elite, costMul = 2.2) {
    const entries = [];
    let cost = 0;
    const cheapest = Math.min(...roster.map(item => item.cost));
    while (cost < target * .85 && entries.length < 512) {
        const candidates = roster.filter(item => cost + item.cost <= target * 1.15);
        if (!candidates.length) break;
        const selected = weighted(rng, candidates);
        entries.push({ kind: selected.kind, elite: false, cost: selected.cost });
        cost += selected.cost;
    }
    if (elite && entries.length) {
        const index = rng.int(entries.length);
        const extra = entries[index].cost * 1.2;
        entries[index] = { ...entries[index], elite: true, cost: Math.round(entries[index].cost * costMul) };
        cost += extra;
        while (cost > target * 1.15 && entries.length > 1) {
            const remove = entries.findIndex(item => !item.elite && cost - item.cost >= target * .85);
            if (remove < 0) break;
            cost -= entries[remove].cost; entries.splice(remove, 1);
        }
    }
    if (cost < target * .85 && cheapest <= target * 1.15 - cost) return null;
    return { entries, cost };
}
/** Bounded deterministic unbounded-knapsack fallback, retaining the once-rolled elite. */
function fallbackBudget(target, roster, elite, costMul = 2.2) {
    const limit = Math.ceil(target * 1.15 * 10);
    const variants = roster.flatMap(item => [
        { kind: item.kind, elite: false, cost: item.cost },
        ...(elite ? [{ kind: item.kind, elite: true, cost: Math.round(item.cost * costMul) }] : [])
    ]);
    const states = new Map([['0:0', []]]);
    for (let amount = 0; amount <= limit; amount += 1) {
        for (let used = 0; used <= (elite ? 1 : 0); used += 1) {
            const state = states.get(`${amount}:${used}`); if (!state) continue;
            for (const entry of variants) {
                const nextUsed = used + Number(entry.elite);
                const next = amount + Math.round(entry.cost * 10);
                const key = `${next}:${nextUsed}`;
                if (next <= limit && nextUsed <= (elite ? 1 : 0) && !states.has(key)) states.set(key, [...state, entry]);
            }
        }
    }
    let best = null;
    for (const [key, entries] of states) {
        const [amount, used] = key.split(':').map(Number);
        if (used !== Number(elite) || amount < target * 8.5 || amount > target * 11.5) continue;
        if (!best || Math.abs(amount / 10 - target) < Math.abs(best.cost - target)) best = { entries, cost: amount / 10 };
    }
    if (!best) throw new Error(`WAVE_CONFIG_UNFEASIBLE:${target}`);
    return best;
}
function feasible(draft, target, roster, run, catalog) {
    if (!draft || !draft.entries.length || Math.abs(draft.cost - target) > target * .15 + .001) return false;
    if (draft.entries.some(entry => !roster.some(item => item.kind === entry.kind))) return false;
    // The renderer/entity cap is a live cap, not a total-wave cap: overflow is queued.
    const antiAir = catalog.towers.some(t => t.levels.some(level => level.flying || level.canHitFlying));
    const magic = catalog.towers.some(t => t.levels.some(level => level.damageType === 'magic' || level.pierce));
    // 开放战场：采集区按后排槽位容量登记（开局仅金属槽占用），不再要求 3 个已部署采集器。
    const collectorSites = (run.collectorSlots || []).length || run.collectors.length;
    // 开放战场无固定塔位，槽位数不再作为波次可行性条件。
    return antiAir && magic && collectorSites >= 3;
}
/** Cached immutable next-wave plan. Queries never advance any random stream. */
export function planWave(run, catalog, multiplier = 1) {
    const point = catalog.points.find(item => item.id === run.pointId);
    const occurrence = run.waveIndex + 1;
    const key = `${run.depth}:${occurrence}:${multiplier}:${run.affixes.join(',')}:${run.modifiers.waveBudget}:${run.modifiers.enemyHp}:${run.nextWaveMultiplier || 1}:${run.waveBudgetRevision || 0}`;
    if (run.waveCache[key]) return run.waveCache[key];
    const rng = keyedRng(run.seed, 'waves', run.depth, occurrence);
    const mild = (run.profileSnapshot.progress?.runs || 0) < 3;
    const base = mild ? catalog.balance.tutorialBudget : catalog.balance.baseBudget;
    const [loRandom, hiRandom] = catalog.balance.budgetRandom || [0.85, 1.15];
    const variation = loRandom + rng.next() * (hiRandom - loRandom);
    const elite = rng.next() < (catalog.balance.eliteChance ?? 0.35);
    const nMul = catalog.balance.waveMultipliers?.[run.batchWaveIndex] ?? (1 + (run.batchWaveIndex || 0) * (catalog.balance.intraWaveGrowth || 0));
    const night = 1; // Batch-only long-night budget is already in modifiers.waveBudget.
    const incidentMul = run.nextWaveMultiplier || 1;
    const target = Math.max(1, Math.round(base * catalog.balance.growth ** (run.depth - 1) * point.pointMul * nMul * variation * night * multiplier * incidentMul * (run.modifiers.waveBudget || 1)));
    const roster = rosterFor(run, catalog);
    if (!roster.length) throw new Error(`EMPTY_ROSTER:${run.pointId}`);
    let draft; let attempts = 0;
    const eliteCostMul = catalog.balance?.eliteCostMultiplier || 2.2;
    const retries = catalog.balance.waveRetries ?? 2;
    for (; attempts < retries; attempts += 1) {
        draft = fillBudget(target, roster, keyedRng(run.seed, 'wave-fill', run.depth, occurrence, attempts), elite, eliteCostMul);
        if (feasible(draft, target, roster, run, catalog)) break;
    }
    if (attempts === retries) draft = fallbackBudget(target, roster, elite, eliteCostMul);
    if (!feasible(draft, target, roster, run, catalog)) throw new Error(`WAVE_CONFIG_UNFEASIBLE:${run.pointId}`);
    const entries = draft.entries.map((entry, index) => ({ ...entry, index }));
    if (hasAffix(run, 'mirror')) {
        entries.slice().sort((a, b) => a.cost - b.cost || a.index - b.index).slice(0, 2)
            .forEach(entry => entries.push({ ...entry, index: entries.length, mirror: true }));
    }
    if (hasAffix(run, 'greed') && entries.length) entries[rng.int(entries.length)].thief = true;
    const hp = entries.reduce((sum, entry) => {
        const definition = roster.find(item => item.kind === entry.kind);
        return sum + definition.hp * (entry.elite ? 2.2 : 1) * (run.modifiers.enemyHp || 1);
    }, 0);
    const plan = { id: `${run.id}:wave:${occurrence}`, index: occurrence, depth: run.depth, budget: target, cost: draft.cost, variation, elite, attempts: Math.min(2, attempts + 1), fallback: attempts === 2, hp, entries, streamState: rng.state, theme: entries[0]?.kind || 'bone_walker' };
    run.waveCache[key] = Object.freeze(plan);
    return run.waveCache[key];
}
export function startPlannedWave(run, catalog, multiplier = 1, options = {}) {
    const plan = planWave(run, catalog, multiplier);
    run.waveIndex += 1; run.batchWaveIndex += 1;
    const inherited = run.wave?.queue || [];
    const baseSpacing = catalog.balance.spawnInterval || 24;
    const maxTicks = Number.isFinite(options.maxSpawnTicks) && options.maxSpawnTicks > 0 ? options.maxSpawnTicks : null;
    const spacing = maxTicks && plan.entries.length > 1
        ? Math.max(1, Math.min(baseSpacing, Math.floor(maxTicks / plan.entries.length)))
        : baseSpacing;
    const start = options.preserveQueue
        ? run.tick
        : Math.max(run.tick, ...inherited.map(entry => entry.due || run.tick));
    const queued = plan.entries.map((entry, i) => ({ ...clone(entry), waveId: plan.id, due: start + i * spacing }));
    run.wave = { id: plan.id, plan, queue: [...inherited, ...queued], startedTick: run.tick, completed: false, suppressHarvest: Boolean(run.nextWaveHarvestBlocked) };
    run.nextWaveMultiplier = 1; run.nextWaveHarvestBlocked = false;
    run.nextWaveTick = run.tick + (catalog.balance.waveInterval || 1200);
    run.randomState.waves = plan.streamState;
    run.dirty += 1;
    return plan;
}
export function waveCount(run, catalog) {
    return (catalog.balance.wavesPerBatch || 2) + (run.modifiers.waveCount || 0);
}
/** Public HP estimate includes shield EHP; stat window is explicitly seconds. */
export function estimateStability(run, catalog) {
    const plan = planWave(run, catalog);
    const definitions = enemyDefinitions(catalog);
    const hpNext = plan.hp + plan.entries.reduce((sum, entry) => sum + (definitions.find(e => (e.kind || e.id) === entry.kind)?.shield || 0) * (entry.elite ? 2.2 : 1), 0);
    const activeSites = run.collectors.filter(site => site.hp > 0);
    const core = run.core;
    let dps = 0;
    for (const tower of run.towers.filter(item => item.hp > 0)) {
        const level = catalog.towers.find(item => item.id === tower.kind)?.levels[tower.level - 1];
        if (!level || !level.damage) continue;
        const coveredSites = activeSites.filter(site => (site.x - tower.x) ** 2 + (site.y - tower.y) ** 2 <= level.range ** 2);
        const coversCore = core ? (core.x - tower.x) ** 2 + (core.y - tower.y) ** 2 <= level.range ** 2 : false;
        // 覆盖：守住采集区或法核任一目标即视为有效覆盖；都不在射程内时按采集区覆盖率计，下限 0.3。
        const coverage = coversCore ? 1 : (activeSites.length ? coveredSites.length / activeSites.length : 0);
        // 塔耐久系数：残血/濒危塔按现存耐久折减（下限 0.25），不再把濒危塔当成满战力估算。
        const towerDurability = clamp(tower.hp / (tower.maxHp || tower.hp), .25, 1);
        const shots = tower.kind === 'arrow' ? (run.modifiers.arrowShots || 1) : 1;
        const armor = plan.entries.reduce((sum, entry) => sum + (definitions.find(e => (e.kind || e.id) === entry.kind)?.armor || 0), 0) / Math.max(1, plan.entries.length);
        const effectiveArmor = clamp(armor * (run.modifiers.enemyArmor || 1) * (1 - (run.modifiers.pierce || 0)), 0, .9);
        const mitigation = level.damageType === 'magic' ? 1 : 1 - effectiveArmor;
        const amp = run.towers.filter(item => item.kind === 'amp' && item.hp > 0 && (item.x - tower.x) ** 2 + (item.y - tower.y) ** 2 <= item.range ** 2).reduce((sum, item) => sum + (item.amp || 0), 0);
        const aura = run.heroPresent ? run.hero.aura || 0 : 0;
        dps += tower.damage * 60 / tower.attackCooldown * shots * mitigation * Math.max(.3, coverage) * towerDurability * (run.modifiers.towerDamage || 1) * (run.modifiers.attackSpeed || 1) * (1 - (tower.corrosion || 0)) * (1 + aura + amp) * (tower.kind === 'cannon' ? 1.6 : 1);
    }
    const stability = catalog.balance?.stability || {};
    const durability = clamp(run.core.hp / run.core.maxHp, stability.durabilityFloor ?? .5, 1);
    const hero = run.heroPresent ? (stability.heroPresent ?? 1) : (stability.heroAway ?? .72);
    const score = hpNext > 0 ? dps * catalog.balance.threatWindow / hpNext * durability * hero : 0;
    const safe = stability.safe ?? 1.3; const risky = stability.risky ?? .9;
    return { score, tier: score >= safe ? 'safe' : score >= risky ? 'risk' : 'danger', hpNext, dps, known: true, threatWindow: catalog.balance.threatWindow, unit: 'DPS × seconds / HP; estimate, not a guarantee' };
}
