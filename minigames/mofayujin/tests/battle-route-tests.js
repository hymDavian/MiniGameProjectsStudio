// Browser-safe pure-call suite. Importing does not execute tests or touch storage.
// 开放战场模型：出生带趋核、静态岩体避让、建筑阻挡承压、飞行忽略地面阻挡。
import { readBattleRoutes } from '../src/adapters/sceneBattleRoutes.js';
import { contextFor, disposeCombat } from '../src/systems/combat/entities.js';
import { spawnDue, moveEnemies, resolveDeaths } from '../src/systems/combat/enemies.js';

const assert = (condition, message) => { if (!condition) throw new Error(message); };
const equal = (actual, expected, message) => assert(JSON.stringify(actual) === JSON.stringify(expected), message);
const close = (actual, expected) => assert(Math.abs(actual - expected) < 1e-8, `coordinate ${actual} != ${expected}`);
function rejected(call) {
    let error;
    try { call(); } catch (caught) { error = caught; }
    assert(error instanceof Error && error.message.startsWith('战场道路无效：'), 'declared invalid roads must throw a Chinese diagnostic');
}
function road(id, route, sequence, start, end) {
    const dx = end.x - start.x, dy = end.y - start.y;
    return { id, type: 'sprite', parentId: null, visible: true, layerId: 'roads',
        transform: { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2,
            width: Math.hypot(dx, dy) + 112, height: 112, rotation: Math.atan2(dy, dx) * 180 / Math.PI, anchorX: .5, anchorY: .5 },
        resource: { assetId: 'public/images/test-road.webp' }, appearance: { opacity: 1 },
        gameplay: { tags: ['battle-road', `route-${route}`, `route-segment:${sequence}`] } };
}
function documentFor(nodes) { return { nodes, layers: [{ id: 'roads', visible: true }] }; }

function makeRun() {
    return { id: 'open-field-test', seed: 'fixed', depth: 1, tick: 10, entitySeq: 0, eventSeq: 0, events: [],
        layout: {}, randomState: { waves: 123 }, core: { id: 'core', x: 1500, y: 560, hp: 100 },
        slots: [{ id: 's1', x: 100, y: 100 }, { id: 's2', x: 500, y: 100 }],
        collectors: [], towers: [], obstacles: [], enemies: [], effects: [], projectiles: [],
        modifiers: {}, affixes: [], reverseThisBatch: false,
        temporary: { metal: 0 }, cargo: { materials: {} }, kills: 0,
        wave: { id: 'wave', queue: [], startedTick: 0, completed: false } };
}
const CATALOG = { balance: { limits: { enemies: 16, projectiles: 16, effects: 32 }, killMetal: 2,
    enemies: [{ kind: 'walker', hp: 100, armor: 0, speed: 60, damage: 7, range: 42, attackCooldown: 60, flying: false, drops: { metal: 4, wood: 1 } },
        { kind: 'moth', hp: 100, armor: 0, speed: 58, damage: 7, range: 42, attackCooldown: 72, flying: true, drops: { wood: 4, herb: 1 } }] } };

export function runBattleRouteTests() {
    const results = [];
    function test(name, execute) {
        try { execute(); results.push({ name, ok: true }); }
        catch (error) { results.push({ name, ok: false, error: error instanceof Error ? error.message : String(error) }); }
    }

    // --- 场景折线解析器（背景装饰，规则层不再消费） ---
    test('roadless legacy documents return no compiled routes', () => {
        equal(readBattleRoutes({ nodes: [] }), [], 'empty document compatibility');
        equal(readBattleRoutes(documentFor([{ id: 'decoration', gameplay: { tags: ['world-background'] } }])), [], 'unrelated sprites ignored');
    });
    test('numeric segment order and round-cap removal recover the actual centerline', () => {
        const nodes = [road('second', 'main', 10, { x: 100, y: 0 }, { x: 100, y: 80 }),
            road('first', 'main', 9, { x: 0, y: 0 }, { x: 100, y: 0 })];
        const before = JSON.stringify(nodes), routes = readBattleRoutes(documentFor(nodes));
        equal(routes[0].sourceNodeIds, ['first', 'second'], 'numeric rather than lexical ordering');
        close(routes[0].points[0].x, 0); close(routes[0].points[0].y, 0);
        close(routes[0].points[1].x, 100); close(routes[0].points[2].x, 100); close(routes[0].points[2].y, 80);
        equal(JSON.stringify(nodes), before, 'reader does not mutate Scene');
    });
    test('rotation recovers diagonal and negative-direction sprite endpoints', () => {
        const routes = readBattleRoutes(documentFor([
            road('diagonal', 'reverse', 1, { x: 80, y: 60 }, { x: 20, y: -20 }),
            road('left', 'reverse', 2, { x: 20, y: -20 }, { x: -30, y: -20 })]));
        const points = routes[0].points;
        close(points[0].x, 80); close(points[0].y, 60);
        close(points[1].x, 20); close(points[1].y, -20); close(points[2].x, -30);
    });
    test('connection gaps at one pixel are accepted, larger gaps rejected', () => {
        const first = road('first', 'main', 1, { x: 0, y: 0 }, { x: 100, y: 0 });
        assert(readBattleRoutes(documentFor([first, road('near', 'main', 2, { x: 101, y: 0 }, { x: 200, y: 0 })])).length === 1, 'inclusive one-pixel tolerance');
        rejected(() => readBattleRoutes(documentFor([first, road('far', 'main', 2, { x: 101.1, y: 0 }, { x: 200, y: 0 })])));
    });
    test('missing sequence numbers are rejected even when geometry still connects', () => {
        rejected(() => readBattleRoutes(documentFor([
            road('first', 'main', 0, { x: 0, y: 0 }, { x: 100, y: 0 }),
            road('third', 'main', 2, { x: 100, y: 0 }, { x: 200, y: 0 })])));
    });

    // --- 开放战场规则 ---
    test('normal waves spawn on the left band; tide enters from the right; reflux drops from the bottom edge', () => {
        const run = makeRun(), context = contextFor(run, CATALOG);
        try {
            for (let i = 0; i < 3; i += 1) run.wave.queue.push({ kind: 'walker', index: i, due: 0 });
            spawnDue(run, CATALOG, context);
            equal(run.enemies.length, 3, 'three ground enemies spawned');
            for (const enemy of run.enemies) {
                assert(Math.abs(enemy.x - 50) <= 1, `left band x≈50, got ${enemy.x}`);
                assert(enemy.y >= 240 && enemy.y <= 900, `left band y in [240,900], got ${enemy.y}`);
            }
            run.reverseThisBatch = true;
            run.wave.queue.push({ kind: 'walker', index: 0, due: 0 });
            spawnDue(run, CATALOG, context);
            assert(Math.abs(run.enemies[3].x - 1870) <= 1, 'tide enters from the right edge');
            run.wave.queue.push({ kind: 'walker', index: 0, due: 0, reflux: true });
            spawnDue(run, CATALOG, context);
            assert(run.enemies[4].y === 980, 'reflux drops from the bottom edge');
            assert(run.enemies[4].x >= 300 && run.enemies[4].x <= 1500, 'reflux x randomized along the bottom edge');
        } finally { disposeCombat(run); }
    });

    test('ground enemies steer toward the core across the open field', () => {
        const run = makeRun(), context = contextFor(run, CATALOG);
        try {
            run.wave.queue.push({ kind: 'walker', index: 0, due: 0 });
            spawnDue(run, CATALOG, context);
            const enemy = run.enemies[0];
            const startX = enemy.x;
            for (let tick = 0; tick < 120; tick += 1) { run.tick = tick; moveEnemies(run, context); }
            assert(enemy.x > startX + 100, `enemy advanced toward core x=${enemy.x.toFixed(0)}`);
            assert(enemy.hp > 0, 'enemy still alive');
        } finally { disposeCombat(run); }
    });

    test('static obstacles repel enemies and keep them out of the rock radius', () => {
        const run = makeRun(), context = contextFor(run, CATALOG);
        try {
            run.obstacles = [{ id: 'rock', x: 600, y: 560, radius: 72 }];
            run.wave.queue.push({ kind: 'walker', index: 0, due: 0 });
            spawnDue(run, CATALOG, context);
            const enemy = run.enemies[0];
            let minDistance = Infinity;
            for (let tick = 0; tick < 240; tick += 1) {
                run.tick = tick; moveEnemies(run, context);
                minDistance = Math.min(minDistance, Math.hypot(enemy.x - 600, enemy.y - 560));
            }
            assert(minDistance >= 55, `enemy never enters the rock (min distance ${minDistance.toFixed(0)} >= 55)`);
        } finally { disposeCombat(run); }
    });

    test('enemies engage the nearest living blocker and resume steering after it falls', () => {
        const run = makeRun(), context = contextFor(run, CATALOG);
        try {
            run.core = { id: 'core', x: 1500, y: 300, hp: 100 };
            run.collectors = [
                { id: 'near', x: 300, y: 300, hp: 100, closed: false },
                { id: 'far', x: 600, y: 300, hp: 100, closed: false }
            ];
            run.wave.queue.push({ kind: 'walker', index: 0, due: 0, x: 50, y: 300 });
            spawnDue(run, CATALOG, context);
            const enemy = run.enemies[0];
            let engaged = false;
            for (let tick = 0; tick < 420; tick += 1) {
                run.tick = tick; moveEnemies(run, context);
                if (run.collectors[0].hp < 100) { engaged = true; break; }
            }
            assert(engaged, 'enemy attacked the nearer blocker');
            equal(run.collectors[1].hp, 100, 'far blocker untouched while near stands');
            // 近阻挡被毁后通路打开，敌人继续向法核方向推进。
            run.collectors[0].hp = 0;
            const beforeX = enemy.x;
            for (let tick = 420; tick < 560; tick += 1) { run.tick = tick; moveEnemies(run, context); }
            assert(enemy.x > beforeX + 20, `enemy resumed advancing after blocker fell (x ${beforeX.toFixed(0)} -> ${enemy.x.toFixed(0)})`);
        } finally { disposeCombat(run); }
    });

    test('flying enemies ignore ground blockers and press the core', () => {
        const run = makeRun(), context = contextFor(run, CATALOG);
        try {
            run.towers = [{ id: 't1', kind: 'arrow', x: 500, y: 560, hp: 100, range: 300 }];
            run.wave.queue.push({ kind: 'moth', index: 0, due: 0 });
            spawnDue(run, CATALOG, context);
            const moth = run.enemies[0];
            assert(moth.flying, 'spawned unit is flying');
            let blockedByTower = false;
            for (let tick = 0; tick < 120; tick += 1) {
                run.tick = tick; moveEnemies(run, context);
                if (Math.hypot(moth.x - 500, moth.y - 560) <= 44) blockedByTower = true;
            }
            assert(!blockedByTower, 'flying moth never engages the ground tower');
        } finally { disposeCombat(run); }
    });

    test('split children inherit parent position and carry no route cursor', () => {
        const run = makeRun(), context = contextFor(run, CATALOG);
        try {
            run.affixes = ['overgrowth'];
            const parent = { id: 'parent', kind: 'walker', x: 160, y: 560, hp: 0, maxHp: 100,
                dying: false, splitChild: false, slowUntil: 0, slow: 0, cooldown: 0 };
            run.enemies.push(parent); resolveDeaths(run, CATALOG, context);
            equal(run.wave.queue.length, 2, 'two children still queued');
            spawnDue(run, CATALOG, context);
            const children = run.enemies.filter(enemy => enemy.splitChild);
            equal(children.length, 2, 'two children spawned');
            for (const child of children) {
                assert(Math.abs(child.x - 160) <= 12, 'child inherits parent x');
                assert(!('route' in child) && !('waypoint' in child) && !('pathProgress' in child), 'no legacy route cursor');
                equal([child.hp, child.speed, child.damage], [30, 60, 7], 'split stats preserved');
            }
        } finally { disposeCombat(run); }
    });

    test('kill pays configured drops: metal/wood/crystal to temporary, herb to cargo', () => {
        const run = makeRun(), context = contextFor(run, CATALOG);
        try {
            run.temporary = { metal: 0, wood: 0, crystal: 0 };
            const walker = { id: 'e1', kind: 'walker', x: 200, y: 560, hp: 0, maxHp: 100, dying: false, slowUntil: 0, slow: 0, cooldown: 0 };
            const moth = { id: 'e2', kind: 'moth', x: 220, y: 560, hp: 0, maxHp: 100, dying: false, slowUntil: 0, slow: 0, cooldown: 0, flying: true };
            run.enemies.push(walker, moth);
            resolveDeaths(run, CATALOG, context);
            equal(run.temporary.metal, 4, 'walker metal drop paid to temporary');
            equal(run.temporary.wood, 1 + 4, 'walker wood and moth wood paid to temporary');
            equal(run.cargo.materials.herb, 1, 'moth herb routes to cargo, not temporary');
        } finally { disposeCombat(run); }
    });

    const failed = results.filter(result => !result.ok);
    return { ok: failed.length === 0, total: results.length, passed: results.length - failed.length, failed: failed.length, results };
}
