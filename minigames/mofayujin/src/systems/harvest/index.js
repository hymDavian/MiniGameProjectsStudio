import { clamp, clone, keyedRng, emit } from '../shared/index.js';

const HZ = 60;
const BASE_SECONDS = 18;
const EPSILON = 1e-9;
const MATERIALS = ['metal', 'wood', 'herb', 'crystal'];
const TIERS = [
    { id: 'coarse', name: '粗采', yield: 1, rare: 0 },
    { id: 'selected', name: '精选', yield: 1.25, rare: .03 },
    { id: 'refined', name: '精粹', yield: 1.5, rare: .08 },
    { id: 'crystallized', name: '凝晶', yield: 1.8, rare: .15 }
];

const number = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
const success = () => ({ ok: true, error: null });
const reject = error => ({ ok: false, error });
const living = collector => number(collector.hp) > 0;
const progressOf = collector => Math.max(0, number(collector.progress));
const complete = run => run.collectors.every(collector => collector.closed || !living(collector));

function stateOf(run) {
    if (!run.harvest) run.harvest = {};
    const state = run.harvest;
    state.closeCount = Math.max(0, Math.floor(number(state.closeCount)));
    state.firstBatchMetal = Math.max(0, number(state.firstBatchMetal));
    return state;
}

function pointOf(run, catalog) {
    const points = catalog?.points;
    return Array.isArray(points)
        ? points.find(point => point.id === run.pointId)
        : points?.[run.pointId];
}

function secondsOf(run, collector, catalog) {
    const duration = Math.max(EPSILON, number(collector.durationMultiplier, 1));
    const pointDuration = Math.max(EPSILON, number(pointOf(run, catalog)?.harvestMultiplier, 1));
    const baseSeconds = Math.max(EPSILON, number(catalog?.balance?.harvestSeconds, BASE_SECONDS));
    return baseSeconds * duration * pointDuration;
}

/** Scene material kinds take precedence. Unknown kinds use point output order. */
function outputOf(run, collector, index, catalog) {
    if (MATERIALS.includes(collector.kind)) return collector.kind;
    const outputs = pointOf(run, catalog)?.outputs;
    const list = Array.isArray(outputs) ? outputs : Object.keys(outputs || {}).sort();
    if (!list.length) return 'metal';
    const output = list[index % list.length];
    const kind = typeof output === 'string' ? output : output?.kind ?? output?.id;
    return kind || 'metal';
}

function failed(run) {
    return run.failed === true || run.terminalLocked === true || run.finished === true ||
        run.phase === 'failed' || run.phase === 'settling' || run.phase === 'result' ||
        (run.core && number(run.core.hp) <= 0) ||
        (!run.zonesEnabled && run.collectors.length > 0 && run.collectors.every(collector => !living(collector)));
}

/** R1: 分区激活下，按区域实际威胁范围判断该采集器是否受威胁暂停；非分区旧模式维持全局威胁判断。 */
function threatened(run, collector) {
    if (run.harvestBlocked === true || (run.wave?.suppressHarvest === true && !run.wave.completed)) return true;
    if (run.zonesEnabled && collector) {
        const zone = (run.zones || []).find(z => z.id === collector.zoneId || z.collectorId === collector.id);
        const radius = number(zone?.threatRadius, 300);
        const localEnemy = (run.enemies || []).some(enemy =>
            number(enemy.hp) > 0 && !enemy.dead &&
            ((enemy.x - collector.x) ** 2 + (enemy.y - collector.y) ** 2) <= radius ** 2
        );
        collector.threatened = localEnemy;
        return localEnemy;
    }
    return (run.enemies || []).some(enemy => number(enemy.hp) > 0 && !enemy.dead) ||
        (run.wave?.queue?.length || 0) > 0 ||
        (run.wave?.spawnQueue?.length || 0) > 0 ||
        (run.spawnQueue?.length || 0) > 0;
}

function heroIsPresent(run, collector) {
    const hero = run.hero;
    const present = !!hero && run.heroPresent === true && hero.away !== true && hero.present !== false &&
        hero.onField !== false && hero.state !== 'exploring' && run.heroAway !== true;
    if (!present) return false;
    // R2: 分区/驻守模式下，英雄必须到达且覆盖当前采集器才提供采集光环
    if (run.zonesEnabled && collector && Number.isFinite(hero.x) && Number.isFinite(hero.y)) {
        if (hero.moving) return false;
        const radius = number(hero.stationRadius, 280);
        return ((hero.x - collector.x) ** 2 + (hero.y - collector.y) ** 2) <= radius ** 2;
    }
    return true;
}

function towerAuraOf(run, collector, catalog) {
    let bonus = 0;
    for (const tower of run.towers || []) {
        if (number(tower.hp) <= 0) continue;
        const definitions = catalog?.towers;
        const definition = Array.isArray(definitions)
            ? definitions.find(item => item.id === tower.kind || item.kind === tower.kind)
            : definitions?.[tower.kind];
        const level = definition?.levels?.find(item => item.level === tower.level);
        // A module pillar explicitly sets harvest=0, so a config fallback must
        // never turn it into a collector amplifier merely because kind='amp'.
        const bonusValue = Math.max(0, number(tower.harvest, number(level?.harvestAmp)));
        const range = Math.max(0, number(tower.range, number(level?.range)));
        if (!bonusValue || !range || !Number.isFinite(tower.x) || !Number.isFinite(tower.y)) continue;
        const distanceSquared = (tower.x - collector.x) ** 2 + (tower.y - collector.y) ** 2;
        if (distanceSquared <= range ** 2) bonus += bonusValue;
    }
    return bonus;
}

function speedOf(run, collector, catalog) {
    const heroAura = heroIsPresent(run, collector) ? number(run.hero.harvestAura) : 0;
    // The run normalizes home duration to a rate; rogue contains temporary
    // multipliers only, so both factors apply exactly once.
    const mechanic = run.mapMechanic;
    const resonanceActive = mechanic?.kind === 'library_resonance' && (mechanic.activeTicks || 0) > 0;
    const resonanceMul = resonanceActive ? 1.25 : 1;
    const speed = number(run.stats?.harvestSpeed, 1) * number(run.modifiers?.harvestSpeed, 1) * resonanceMul;
    return Math.max(0, speed) * Math.max(0, 1 + heroAura) *
        (1 + towerAuraOf(run, collector, catalog));
}

function overcapAllowed(run, stabilityScore) {
    const score = number(stabilityScore, number(run.stabilityScore));
    if (score < 1.3) return false;
    const permissions = run.stats?.autoPermissions;
    const permitted = number(run.stats?.autoLevel) >= 4 &&
        (!permissions || permissions.autoHarvest === true);
    const automatic = permitted && run.autoPolicy?.harvest === 'overcap';
    if (run.phase === 'autoWave' || run.auto === true || run.automatic === true) return automatic;
    return run.harvestPolicy === 'overcap';
}

function capOf(run, collector, catalog) {
    const extraSeconds = 10 * (1 + Math.max(0, Math.floor(number(run.modifiers?.overcap))));
    return 1 + extraSeconds / secondsOf(run, collector, catalog);
}

function tierOf(progress) {
    if (progress > 1) return TIERS[3];
    if (progress >= .66) return TIERS[2];
    if (progress >= .33) return TIERS[1];
    return TIERS[0];
}

function rareChance(run, collector, tier, catalog) {
    const harvestRules = catalog?.balance?.harvest || {};
    const extraSeconds = Math.max(0, progressOf(collector) - 1) * secondsOf(run, collector, catalog);
    const overcapSeconds = harvestRules.overcapSeconds ?? 10;
    const overcapRareStep = harvestRules.overcapRareStep ?? .02;
    const extraSteps = Math.floor((extraSeconds + EPSILON) / overcapSeconds);
    const depth = Math.max(1, Math.floor(number(run.depth, 1)));
    const rareBonus = number(run.stats?.rareBonus) +
        number(run.modifiers?.rare, number(run.stats?.rare, number(run.stats?.harvestRare)));
    const base = tier.rare + rareBonus + extraSteps * overcapRareStep;
    const depthGrowth = catalog?.balance?.rareDepthGrowth ?? 1.4;
    return clamp(base * Math.pow(depthGrowth, depth - 1) *
        Math.max(0, number(run.modifiers?.rareMultiplier, 1)), 0, 1);
}

function walletsOf(run) {
    if (!run.cargo) run.cargo = {};
    if (!run.cargo.materials) run.cargo.materials = {};
    if (!run.cargo.treasures) run.cargo.treasures = [];
    if (!run.temporary) run.temporary = {};
}

function add(wallet, kind, amount) {
    wallet[kind] = Math.max(0, number(wallet[kind])) + amount;
}

/** Never manufactures blueprint IDs: use the point's configured output/pool. */
function blueprintOf(point, output, rng) {
    const pool = point?.blueprints || point?.blueprintPool || [];
    const ids = pool.map(entry => typeof entry === 'string' ? entry : entry?.id)
        .filter(id => typeof id === 'string').sort();
    return ids.length ? ids[Math.floor(rng.next() * ids.length)] : null;
}

function finishFirstBatch(run, state) {
    if (state.firstBatchComplete || number(run.depth, 1) !== 1 || !complete(run)) return;
    const harvestedAny = run.collectors.some(c => (c.harvestResult?.amount || 0) > 0);
    if (!harvestedAny) return;
    // Tutorial completion supply grant: only when real harvest occurred, never on 0-progress close.
    const missing = Math.max(0, 60 - state.firstBatchMetal);
    if (missing) add(run.temporary, 'metal', missing);
    state.firstBatchMetal += missing;
    state.firstBatchComplete = true;
}

function closeOne(run, collector, index, catalog) {
    const state = stateOf(run);
    walletsOf(run);
    const progress = progressOf(collector);
    const clampedProgress = clamp(progress, 0, 1);
    const tier = tierOf(progress);
    const output = outputOf(run, collector, index, catalog);
    const baseYield = Math.max(0, number(catalog?.balance?.harvest?.baseYield ?? catalog?.balance?.harvestYield, 20));
    const zoneYield = run.zonesEnabled ? number((run.zones || []).find(z => z.id === collector.zoneId)?.yieldMultiplier, 1) : 1;
    const yieldMultiplier = Math.max(0, number(run.modifiers?.yield, number(run.stats?.yield, 1))) * zoneYield;
    const amount = progress <= 0 ? 0 : Math.max(0, Math.floor(baseYield * clampedProgress * tier.yield * yieldMultiplier));
    const material = MATERIALS.includes(output) ? output : 'crystal';

    let rare = false;
    let chance = 0;
    let blueprint = null;

    if (amount > 0) {
        const closeCount = state.closeCount;
        // Stable Scene ordinal and successful-close ordinal isolate this stream from
        // combat, waves, visual randomness and rejected/duplicate commands.
        const rng = keyedRng(run.seed, 'drops', number(run.depth, 1), `${index}:${closeCount}`);
        chance = rareChance(run, collector, tier, catalog);
        rare = collector.guaranteedRare === true || rng.next() < chance;
        const point = pointOf(run, catalog);
        blueprint = (rare || output === 'blueprint' || point?.id === 'library') ? blueprintOf(point, output, rng) : null;

        // R0三类钱包分离：普通采集只进入待带回货物(cargo)，不再自动双份加入局内建造补给(temporary)。
        add(run.cargo.materials, material, amount);
        if (number(run.depth, 1) === 1 && !state.firstBatchComplete && material === 'metal') {
            state.firstBatchMetal += amount;
        }
        if (blueprint) {
            if (!run.cargo.blueprints) run.cargo.blueprints = [];
            if (!run.cargo.blueprints.includes(blueprint)) run.cargo.blueprints.push(blueprint);
        }
        if (rare) {
            run.cargo.treasures.push({
                id: `harvest:${run.id ?? run.seed}:${number(run.depth, 1)}:${index}:${closeCount}`,
                kind: 'crystal_cache', name: '凝晶宝匣', slots: 1, value: 80
            });
        }
        state.closeCount += 1;
        // 收益入账事件：携带材料种类、数量与采集器世界坐标，供 UI 播放漂浮奖励飞入动画。
        // 夹具/兼容 run 可能没有 events 数组，此时静默跳过，不影响结算本身。
        if (Array.isArray(run.events)) {
            emit(run, 'HarvestGained', {
                kind: material, amount, rare, tier: tier.id, blueprint: blueprint || null,
                collectorId: collector.id, x: collector.x, y: collector.y
            });
        }
    }

    collector.progress = progress;
    collector.closed = true;
    if (run.zonesEnabled) {
        collector.active = false;
        if (Array.isArray(run.zones)) {
            const zone = run.zones.find(z => z.collectorId === collector.id);
            if (zone) { zone.active = false; zone.sealed = true; }
        }
    }
    collector.harvestResult = clone({ tier: tier.id, amount, kind: material, rare, rareChance: chance, blueprint });
    finishFirstBatch(run, state);
    run.dirty = number(run.dirty) + 1;
}

/**
 * Advance exactly one 60 Hz simulation tick. The run driver owns phase/failure
 * transitions, hero-away auto waves and tutorial gates. Never clears enemies or
 * queues, increments run.tick, or changes run.phase.
 * @param {any} run
 * @param {any} catalog
 * @param {number} [stabilityScore]
 */
export function stepHarvest(run, catalog, stabilityScore) {
    if (!run || !Array.isArray(run.collectors)) return reject('INVALID_RUN');
    if (failed(run)) return reject('RUN_FAILED');
    if (!run.zonesEnabled && threatened(run)) return success();
    const overcap = overcapAllowed(run, stabilityScore);
    for (let index = 0; index < run.collectors.length; index += 1) {
        const collector = run.collectors[index];
        if (collector.closed || !living(collector)) continue;
        if (run.zonesEnabled && collector.active === false) continue;
        if (run.zonesEnabled && threatened(run, collector)) continue;
        const speed = speedOf(run, collector, catalog);
        const stop = overcap ? capOf(run, collector, catalog) : 1;
        const before = progressOf(collector);
        let next = Math.max(before, Math.min(stop, before + speed / (secondsOf(run, collector, catalog) * HZ)));
        if (next < stop && next + EPSILON >= stop) next = stop;
        collector.progress = next;
        if (next !== before) run.dirty = number(run.dirty) + 1;
        if (next >= stop) closeOne(run, collector, index, catalog);
    }
    return success();
}

/**
 * Close one live site, or all live open sites when collectorId is null/undefined.
 * Zero-progress closure is legal; the run driver enforces the tutorial gate.
 * Closing never removes threats; rejected commands consume no randomness.
 * @param {any} run
 * @param {string|number|null|undefined} collectorId
 * @param {any} catalog
 * @returns {{ok: boolean, error: string|null}}
 */
export function closeCollector(run, collectorId, catalog) {
    if (!run || !Array.isArray(run.collectors)) return reject('INVALID_RUN');
    if (failed(run)) return reject('RUN_FAILED');
    if (collectorId !== undefined && collectorId !== null) {
        const index = run.collectors.findIndex(collector => collector.id === collectorId);
        if (index < 0) return reject('COLLECTOR_NOT_FOUND');
        const collector = run.collectors[index];
        if (!living(collector)) return reject('COLLECTOR_DESTROYED');
        if (collector.closed) return reject('ALREADY_CLOSED');
        closeOne(run, collector, index, catalog);
        return success();
    }
    const open = run.collectors.map((collector, index) => ({ collector, index }))
        .filter(({ collector }) => living(collector) && !collector.closed);
    if (!open.length) return reject('ALREADY_CLOSED');
    for (const { collector, index } of open) closeOne(run, collector, index, catalog);
    return success();
}

/**
 * Attach a collector to an empty rear slot. Command layer owns phase / wallet /
 * cost validation; this only builds the instance and links slot + zone state.
 * Newly attached collector stays inactive until the player activates its zone.
 * @param {any} run
 * @param {{id:string,kind:string,x:number,y:number}} slot
 * @param {any} catalog
 * @returns {{ok:boolean,error?:string,collector?:any}}
 */
export function attachCollector(run, slot, catalog) {
    if (!run || !Array.isArray(run.collectors) || !slot) return reject('INVALID_RUN');
    const id = `collector:${slot.id}`;
    if (run.collectors.some(c => c.id === id)) return reject('SLOT_OCCUPIED');
    const zone = (run.zones || []).find(z => z.id === slot.zoneId)
        ?? (run.zones || []).find(z => z.resourceKind === slot.kind);
    const collector = {
        id, slotId: slot.id, kind: slot.kind,
        zoneId: zone?.id ?? null, x: slot.x, y: slot.y,
        hp: catalog.balance.collectorHp, maxHp: catalog.balance.collectorHp,
        active: false, threatened: false, progress: 0, closed: false
    };
    run.collectors.push(collector);
    slot.occupied = true;
    slot.collectorId = id;
    if (zone) {
        zone.collectorId = id;
        zone.active = false;
        zone.sealed = false;
        zone.destroyed = false;
    }
    return { ok: true, collector };
}

/**
 * Reset only existing Scene-owned sites for a new batch. Preserve identity,
 * position, kind, HP/death and hidden-site flags; never create global layouts,
 * repair collectors, clear cargo, or reset successful-close RNG accounting.
 * @param {any} run
 * @param {any} catalog
 */
export function resetHarvest(run, catalog) {
    if (!run || !Array.isArray(run.collectors)) return reject('INVALID_RUN');
    stateOf(run);
    for (let index = 0; index < run.collectors.length; index += 1) {
        const collector = run.collectors[index];
        if (!MATERIALS.includes(collector.kind)) {
            const output = outputOf(run, collector, index, catalog);
            if (MATERIALS.includes(output)) collector.kind = output;
        }
        collector.progress = 0;
        collector.closed = !living(collector);
        if (run.zonesEnabled) {
            collector.active = living(collector);
        }
        delete collector.harvestResult;
    }
    if (run.zonesEnabled && Array.isArray(run.zones)) {
        run.zones.forEach((zone) => {
            const col = (run.collectors || []).find(c => c.id === zone.collectorId);
            zone.active = Boolean(col && living(col));
            zone.sealed = false;
            zone.destroyed = false;
        });
    }
    run.dirty = number(run.dirty) + 1;
    return success();
}
