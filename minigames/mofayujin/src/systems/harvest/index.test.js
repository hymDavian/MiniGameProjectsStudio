import { stepHarvest, closeCollector, resetHarvest } from './index.js';

const DEFAULT_CATALOG = { balance: { harvestYield: 20 }, points: [
    { id: 'ruins', outputs: ['metal', 'crystal'], harvestMultiplier: 1 },
    { id: 'library', outputs: ['blueprint', 'scroll'], harvestMultiplier: 1.4 }
] };

function deepEqual(left, right) {
    if (Object.is(left, right)) return true;
    if (!left || !right || typeof left !== 'object' || typeof right !== 'object') return false;
    if (Array.isArray(left) !== Array.isArray(right)) return false;
    const leftKeys = Object.keys(left).sort(), rightKeys = Object.keys(right).sort();
    return leftKeys.length === rightKeys.length && leftKeys.every((key, index) =>
        key === rightKeys[index] && deepEqual(left[key], right[key]));
}

const assert = {
    equal(actual, expected) {
        if (!Object.is(actual, expected)) {
            throw new Error(`Expected ${JSON.stringify(expected)}, received ${JSON.stringify(actual)}`);
        }
    },
    ok(value) {
        if (!value) throw new Error('Expected a truthy assertion');
    },
    deepEqual(actual, expected) {
        if (!deepEqual(actual, expected)) throw new Error('Expected structurally equal domain values');
    }
};

function makeRun(overrides = {}) {
    return {
        id: 'harvest-test', seed: 19, depth: 1, phase: 'defense', tick: 0,
        pointId: 'ruins', core: { hp: 100 }, heroPresent: false,
        stats: { harvestSpeed: 1, autoLevel: 0 },
        modifiers: { harvestSpeed: 1, yield: 1, rare: 0, overcap: 0 },
        harvestPolicy: 'full', autoPolicy: { harvest: 'full' },
        cargo: { materials: {}, treasures: [] }, temporary: {},
        wave: { queue: [], completed: true }, enemies: [],
        collectors: [0, 1, 2].map(index => ({
            id: `c${index}`, x: index * 50, y: 10, kind: 'metal',
            hp: 100, maxHp: 100, progress: 0, closed: false
        })), ...overrides
    };
}

/**
 * Browser-safe, synchronous domain suite. Importing this module runs nothing.
 * Each invocation uses fresh runs and reports every case, without Node globals,
 * storage, timers, DOM or mutation of the supplied catalog.
 * @param {any} [catalog]
 * @returns {{ok:boolean,total:number,passed:number,failed:number,results:Array<{name:string,ok:boolean,error?:string}>}}
 */
export function runHarvestTests(catalog = DEFAULT_CATALOG) {
    const results = [];
    function test(name, execute) {
        try {
            execute();
            results.push({ name, ok: true });
        } catch (error) {
            results.push({ name, ok: false, error: error instanceof Error ? error.message : String(error) });
        }
    }
    function ticks(run, count, score = 1) {
        for (let index = 0; index < count; index += 1) stepHarvest(run, catalog, score);
    }

    test('one call advances one 60 Hz tick; the 1080th tick closes at refined', () => {
        const run = makeRun();
        ticks(run, 1079);
        assert.equal(run.collectors.some(collector => collector.closed), false);
        ticks(run, 1);
        assert.ok(run.collectors.every(collector => collector.closed && collector.progress === 1));
        assert.equal(run.cargo.materials.metal, 90);
        assert.equal(run.temporary.metal || 0, 0);
        assert.equal(run.collectors[0].harvestResult.tier, 'refined');
        assert.equal(run.tick, 0);
        assert.equal(run.phase, 'defense');
    });

    test('harvestSeconds from balance catalog overrides the 18s base duration', () => {
        const slowCatalog = { balance: { harvestYield: 20, harvestSeconds: 24 }, points: DEFAULT_CATALOG.points };
        const run = makeRun();
        for (let index = 0; index < 24 * 60 - 1; index += 1) stepHarvest(run, slowCatalog, 1);
        assert.equal(run.collectors.some(collector => collector.closed), false);
        stepHarvest(run, slowCatalog, 1);
        assert.ok(run.collectors.every(collector => collector.closed && collector.progress === 1));
    });

    test('living enemies, future queued spawns and suppressHarvest each pause progress', () => {
        const mutations = [
            run => { run.enemies = [{ hp: 1 }]; },
            run => { run.wave.queue = [{ spawnTick: 10000 }]; },
            run => { run.wave.spawnQueue = [{}]; },
            run => { run.spawnQueue = [{}]; },
            run => { run.wave.suppressHarvest = true; run.wave.completed = false; }
        ];
        for (const mutate of mutations) {
            const run = makeRun();
            mutate(run);
            const snapshot = JSON.stringify(run);
            ticks(run, 60);
            assert.equal(JSON.stringify(run), snapshot);
        }
    });

    test('only an explicitly present hero supplies the additive aura', () => {
        const present = makeRun({ heroPresent: true, hero: { harvestAura: .5 } });
        const absent = makeRun({ heroPresent: false, hero: { harvestAura: .5 } });
        ticks(present, 1);
        ticks(absent, 1);
        assert.ok(Math.abs(present.collectors[0].progress / absent.collectors[0].progress - 1.5) < 1e-9);
    });

    test('close tiers use exact .33/.66 boundaries and progress above 1 is overcap', () => {
        for (const [progress, amount, tier] of [
            [0, 0, 'coarse'], [.329, 6, 'coarse'], [.33, 8, 'selected'],
            [.66, 19, 'refined'], [1, 30, 'refined'], [1.01, 36, 'crystallized']
        ]) {
            const run = makeRun();
            run.collectors[0].progress = progress;
            assert.equal(closeCollector(run, 'c0', catalog).ok, true);
            assert.equal(run.cargo.materials.metal || 0, amount);
            assert.equal(run.collectors[0].harvestResult.tier, tier);
        }
    });

    test('manual overcap needs the 1.3 threshold and stops after ten extra base seconds', () => {
        const denied = makeRun({ harvestPolicy: 'overcap' });
        ticks(denied, 1080, 1.299);
        assert.equal(denied.collectors[0].progress, 1);
        assert.equal(denied.collectors[0].closed, true);
        const allowed = makeRun({ harvestPolicy: 'overcap' });
        ticks(allowed, 1080, 1.3);
        assert.equal(allowed.collectors[0].closed, false);
        ticks(allowed, 600, 1.3);
        assert.equal(allowed.collectors[0].closed, true);
        assert.ok(Math.abs(allowed.collectors[0].harvestResult.rareChance - .17) < 1e-9);
    });

    test('overcap relic extends the cap by another ten base seconds', () => {
        const run = makeRun({ harvestPolicy: 'overcap' });
        run.modifiers.overcap = 1;
        ticks(run, 1680, 1.3);
        assert.equal(run.collectors[0].closed, false);
        ticks(run, 600, 1.3);
        assert.equal(run.collectors[0].closed, true);
        assert.ok(Math.abs(run.collectors[0].harvestResult.rareChance - .19) < 1e-9);
    });

    test('auto overcap rejects insufficient auto level or explicit permission denial', () => {
        for (const stats of [{ autoLevel: 3 }, { autoLevel: 4, autoPermissions: { autoHarvest: false } }]) {
            const run = makeRun({ phase: 'autoWave', stats, autoPolicy: { harvest: 'overcap' } });
            ticks(run, 1080, 1.3);
            assert.equal(run.collectors[0].closed, true);
        }
        const run = makeRun({ phase: 'autoWave', stats: { autoLevel: 4 }, autoPolicy: { harvest: 'overcap' } });
        ticks(run, 1080, 1.3);
        assert.equal(run.collectors[0].closed, false);
    });

    test('manual closure skips destroyed sites and neither clears threats nor changes phase', () => {
        const run = makeRun();
        run.collectors[0].progress = 1;
        run.collectors[2].progress = 1;
        run.collectors[1].hp = 0;
        run.enemies = [{ hp: 100 }];
        run.wave.queue = [{ spawnTick: 100 }];
        assert.equal(closeCollector(run, undefined, catalog).ok, true);
        assert.equal(run.cargo.materials.metal, 60);
        assert.equal(run.temporary.metal || 0, 0);
        assert.equal(run.collectors[1].harvestResult, undefined);
        assert.equal(run.enemies.length, 1);
        assert.equal(run.wave.queue.length, 1);
        assert.equal(run.phase, 'defense');
        const snapshot = JSON.stringify(run);
        assert.equal(closeCollector(run, undefined, catalog).ok, false);
        assert.equal(JSON.stringify(run), snapshot);
    });

    test('failure rejects closure without rewarding or spending a random counter', () => {
        const run = makeRun();
        run.core.hp = 0;
        const snapshot = JSON.stringify(run);
        assert.equal(closeCollector(run, undefined, catalog).error, 'RUN_FAILED');
        assert.equal(stepHarvest(run, catalog).error, 'RUN_FAILED');
        assert.equal(JSON.stringify(run), snapshot);
    });

    test('hidden site doubles duration and guarantees a correctly shaped rare treasure', () => {
        const run = makeRun();
        run.collectors = [{ ...run.collectors[0], id: 'hidden', durationMultiplier: 2, guaranteedRare: true }];
        ticks(run, 1080);
        assert.equal(run.collectors[0].closed, false);
        assert.ok(Math.abs(run.collectors[0].progress - .5) < 1e-9);
        ticks(run, 1080);
        assert.equal(run.collectors[0].closed, true);
        assert.equal(run.cargo.treasures.length, 1);
        assert.deepEqual({ ...run.cargo.treasures[0], id: 'stable' }, {
            id: 'stable', kind: 'crystal_cache', name: '凝晶宝匣', slots: 1, value: 80
        });
    });

    test('reset preserves Scene positions, valid kinds, death and successful close accounting', () => {
        const run = makeRun();
        run.collectors[0].kind = 'wood';
        run.collectors[1].hp = 0;
        closeCollector(run, undefined, catalog);
        const count = run.harvest.closeCount;
        const cargo = JSON.stringify(run.cargo);
        resetHarvest(run, catalog);
        assert.equal(run.collectors[0].kind, 'wood');
        assert.equal(run.collectors[0].x, 0);
        assert.equal(run.collectors[0].closed, false);
        assert.equal(run.collectors[0].progress, 0);
        assert.equal(run.collectors[1].hp, 0);
        assert.equal(run.collectors[1].closed, true);
        assert.equal(run.harvest.closeCount, count);
        assert.equal(JSON.stringify(run.cargo), cargo);
    });

    test('point output fallback is stable and existing Scene kinds remain authoritative', () => {
        const run = makeRun();
        run.collectors[0].kind = 'wood';
        run.collectors[1].kind = 'unknown';
        resetHarvest(run, catalog);
        assert.equal(run.collectors[0].kind, 'wood');
        assert.equal(run.collectors[1].kind, 'crystal');
    });

    test('identical command/tick sequences produce identical drops', () => {
        const left = makeRun(), right = makeRun();
        for (const run of [left, right]) {
            ticks(run, 700);
            closeCollector(run, 'c1', catalog);
            ticks(run, 400);
        }
        assert.deepEqual(left, right);
    });

    const passed = results.filter(result => result.ok).length;
    return { ok: passed === results.length, total: results.length, passed,
        failed: results.length - passed, results };
}
