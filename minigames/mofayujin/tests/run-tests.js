// Browser-only test harness. Importing does not run tests or a simulation.
import { loadCatalog } from '../src/config/emberCatalog.js';
import { createRun, commandRun, stepRun, estimateStability, quoteSettlement, beginAutoWave, restoreDefense, tutorialStep, syncZoneStates } from '../src/systems/run/index.js';
import { planAuto } from '../src/systems/defense/index.js';
import { packCargo } from '../src/systems/cargo/index.js';
import { planWave } from '../src/systems/wave/index.js';
import { deriveModifiers, drawAffix } from '../src/systems/rogue/index.js';
import { runHarvestTests } from '../src/systems/harvest/index.test.js';
import { runBattleRouteTests } from './battle-route-tests.js';
import { contextFor, damageEnemy } from '../src/systems/combat/entities.js';
import { spawnDue, moveEnemies } from '../src/systems/combat/enemies.js';
import { useHeroSkill } from '../src/systems/combat/index.js';
import { createProfile, deriveHome, deriveHero } from '../src/systems/home/index.js';
import { settlementProfile } from '../src/app/profileTransactions.js';
import { clone, hash32, createRng, keyedRng } from '../src/systems/shared/index.js';

const assert = (condition, message) => { if (!condition) throw new Error(message); };
const equal = (actual, expected, message) => assert(JSON.stringify(actual) === JSON.stringify(expected), `${message}: ${JSON.stringify(actual)} != ${JSON.stringify(expected)}`);
/** Test fixture only; production createRun always requires the active Scene layout. */
export function ruleTestLayout(pointId = 'ruins') {
    const count = { ruins: 6, forest: 7, library: 7, rift: 8, crypt: 7 }[pointId];
    const candidates = [[450, 390], [700, 390], [950, 390], [1200, 390], [650, 690], [1050, 690], [1350, 690], [1450, 390]];
    return { sceneId: `fixture-${pointId}`, sceneRevision: 1, nodeCount: count + 4,
        slots: candidates.slice(0, count).map(([x, y], i) => ({ id: `s${i}`, x, y })),
        collectors: [600, 900, 1200].map((x, i) => ({ id: `c${i}`, x, y: 540, kind: i % 2 ? 'crystal' : 'metal' })), core: { x: 1580, y: 540 } };
}
function fixture(catalog, seed = 'rules-1', pointId = 'ruins', runs = 3, stats = {}) {
    const profile = createProfile();
    profile.progress.runs = runs; profile.progress.tutorial = runs ? 4 : 0;
    return createRun({ id: `test:${seed}`, seed, pointId, catalog, layout: ruleTestLayout(pointId),
        profile, stats: { ...deriveHome(profile), ...stats }, hero: deriveHero(profile) });
}
function fourArrows(run, catalog) {
    for (const slot of run.slots.filter(s => !s.locked && s.enabled !== false).slice(0, 4)) {
        assert(commandRun(run, { type: 'build', slotId: slot.id, kind: 'arrow' }, catalog).ok, 'four-arrow build');
    }
}
/** Put a run into the hero-absent auto-defense phase with autoUpgrade allowed. */
function enterAutoDefense(run) {
    run.phase = 'autoWave';
    run.heroPresent = false;
    run.hero = { ...(run.hero || {}), present: false, away: true, state: 'exploring' };
    run.stats = { autoPermissions: { autoRepair: false, autoUpgrade: true, autoSkill: false, autoHarvest: false } };
}
/** Proxy opening defense: 2 arrow + frost + cannon, representing a mixed full build.
 * 首档（runs=0）已由规则层预置两座推荐箭塔，不再重复凑满配四塔，避免与真实开局材料口径冲突。 */
function openingDefense(run, catalog) {
    const plan = run.firstWindowOnlyExtract ? ['frost', 'cannon'] : ['arrow', 'arrow', 'frost', 'cannon'];
    const slots = run.slots.filter(s => !s.locked && s.enabled !== false);
    plan.forEach((kind, i) => {
        const slot = slots[i];
        if (slot) assert(commandRun(run, { type: 'build', slotId: slot.id, kind }, catalog).ok, `opening build ${kind}`);
    });
}
function snapshot(run) {
    return JSON.stringify({ phase: run.phase, depth: run.depth, tick: run.tick, waveIndex: run.waveIndex,
        core: run.core.hp, sites: run.collectors.map(s => [s.hp, s.progress, s.closed]),
        enemies: run.enemies.map(e => [e.id, e.kind, e.hp, e.x, e.y]), queue: run.wave.queue,
        random: run.randomState, rogue: run.rogueCounters, cargo: run.cargo, quote: run.result });
}
function playFirst(run, catalog, hz = 60) {
    fourArrows(run, catalog); assert(commandRun(run, { type: 'start' }, catalog).ok, 'start');
    let accumulator = 0; let frames = 0;
    while (run.phase === 'defense' && frames < hz * 240) {
        accumulator += 60 / hz;
        const ticks = Math.floor(accumulator + 1e-9); accumulator -= ticks;
        if (ticks) stepRun(run, ticks, catalog);
        frames += 1;
    }
    return run;
}
function testCases(catalog) {
    return [
        ['catalog cardinality and three levels', () => {
            equal([catalog.towers.length, catalog.points.length, catalog.affixes.length, catalog.relics.length, catalog.incidents.length, catalog.balance.enemies.length], [6, 5, 16, 32, 9, 10], 'tables');
            assert(catalog.towers.every(t => t.levels.length === 3), 'three levels');
        }],
        ['known deterministic vectors and stream isolation', () => {
            equal(hash32('hello'), 1335831723, 'FNV vector');
            const rng = createRng(1);
            equal([rng.next(), rng.next(), rng.next()].map(v => v * 4294967296), [270369, 67634689, 2647435461], 'xorshift vector');
            const before = keyedRng('same', 'waves').next(); keyedRng('same', 'drops').next();
            equal(keyedRng('same', 'waves').next(), before, 'stream isolation');
        }],
        ['Scene layout is the only source', () => {
            const run = fixture(catalog); equal(run.slots, ruleTestLayout().slots, 'Scene slots');
            equal(run.core.x, ruleTestLayout().core.x, 'Scene core');
        }],
        ['rejected command is atomic and consumes no random counter', () => {
            const run = fixture(catalog); const before = snapshot(run); const money = clone(run.temporary);
            assert(!commandRun(run, { type: 'build', slotId: 'missing', kind: 'arrow' }, catalog).ok, 'reject slot');
            equal(run.temporary, money, 'no money'); equal(snapshot(run), before, 'no rule mutation');
        }],
        ['epoch rejects duplicate build', () => {
            const run = fixture(catalog); const epoch = run.phaseEpoch;
            assert(commandRun(run, { type: 'build', slotId: 's0', kind: 'arrow', epoch }, catalog).ok, 'first click');
            const money = clone(run.temporary);
            equal(commandRun(run, { type: 'build', slotId: 's1', kind: 'arrow', epoch }, catalog).error, 'STALE_PHASE', 'double click');
            equal(run.temporary, money, 'duplicate no cost');
        }],
        ['prediction cache retains actual next composition and budget tolerance', () => {
            for (let i = 0; i < 50; i += 1) {
                const run = fixture(catalog, `budget-${i}`); const a = planWave(run, catalog); const b = planWave(run, catalog);
                assert(a === b, 'same cached object'); assert(Math.abs(a.cost - a.budget) <= a.budget * .15 + .001, 'budget tolerance');
                equal(a.entries.filter(e => e.elite).length, Number(a.elite), 'elite once');
            }
        }],
        ['4-arrow no-relic first batch can be defended', () => {
            const run = fixture(catalog, 'four-arrow'); playFirst(run, catalog);
            assert(run.phase === 'choice' && run.core.hp > 0, `first batch ${run.phase}`);
            assert(run.temporary.metal >= 20, 'temporary metal preserved');
        }],
        ['R0 zero progress close yields zero and does not trigger choice while enemies remain', () => {
            const run = fixture(catalog, 'r0-zero'); fourArrows(run, catalog); commandRun(run, { type: 'start' }, catalog); stepRun(run, 1, catalog);
            const metalBefore = run.temporary.metal;
            assert(commandRun(run, { type: 'close', collectorId: 'c0' }, catalog).ok, 'close 0 progress');
            equal(run.cargo.materials.metal || 0, 0, '0 progress yields 0 cargo');
            equal(run.temporary.metal, metalBefore, 'no temporary supply on harvest');
            equal(run.phase, 'defense', 'remains in defense while enemies exist');
        }],
        ['hit effect carries the damage amount for the floating damage number', () => {
            const run = fixture(catalog, 'floater-amount');
            const context = contextFor(run, catalog);
            const enemy = { id: 'e:test', kind: 'bone_walker', x: 900, y: 540, hp: 100, maxHp: 100, armor: 0, shield: 0, hitTick: -1 };
            run.enemies.push(enemy);
            damageEnemy(run, context, enemy, 27, 'physical');
            const hit = run.effects.find(e => e.kind === 'hit');
            assert(hit, 'hit effect emitted');
            equal(hit.amount, 27, 'amount rounded');
            equal(enemy.hp, 73, 'enemy hp reduced');
        }],
        ['R0 extract cannot bypass the defense countdown even with an explicit immediate flag', () => {
            const run = fixture(catalog, 'r0-extract-immediate');
            fourArrows(run, catalog);
            run.phase = 'choice'; run.enemies = []; run.wave.queue = [];
            assert(commandRun(run, { type: 'extract', immediate: true }, catalog).ok, 'extract accepted');
            equal(run.phase, 'extractDefense', 'enters extraction defense');
            assert(!run.terminalLocked && !run.result, 'nothing settled before survival');
            stepRun(run, 720, catalog);
            assert(run.terminalLocked && run.result?.reason === 'extract', 'settled only after surviving countdown');
        }],
        ['R0 settlement keeps encounter discoveries only on successful extract with returned cargo', () => {
            const run = { seen: ['enemy:bone_walker', 'affix:gale'], affixes: ['gale'], hero: { id: 'mage' } };
            const base = { treasures: [], blueprints: [], tokens: [], shards: 0, returnedModules: [], seen: [] };
            const failure = settlementProfile(createProfile(), { ...base, reason: 'failure', materials: { metal: 5 }, seen: run.seen }, run);
            assert(failure.ok, 'failure settlement applies');
            equal(failure.profile.progress.seen, [], 'failure drops encounter discoveries');
            const empty = settlementProfile(createProfile(), { ...base, reason: 'extract', materials: {}, seen: run.seen }, run);
            assert(empty.ok, 'empty extract applies');
            equal(empty.profile.progress.seen, [], 'empty-handed extract drops discoveries');
            const loot = settlementProfile(createProfile(), { ...base, reason: 'extract', materials: { metal: 10 }, seen: run.seen }, run);
            assert(loot.ok, 'loot extract applies');
            assert(loot.profile.progress.seen.includes('affix:gale'), 'successful extract with cargo keeps discoveries');
        }],
        ['Daily goals progress writes back on extract, failure does not count runs or harvest', () => {
            const run = { seen: ['enemy:bone_walker'], affixes: [], hero: { id: 'mage' } };
            const base = { treasures: [], blueprints: [], tokens: [], shards: 0, returnedModules: [], seen: ['enemy:bone_walker'] };
            const ok = settlementProfile(createProfile(), { ...base, reason: 'extract', materials: { metal: 10 } }, run, '2026-12-20');
            assert(ok.ok, 'extract settlement applies');
            equal(ok.profile.daily.goals.day, '2026-12-20');
            equal(ok.profile.daily.goals.progress.runs, 1);
            equal(ok.profile.daily.goals.progress.harvest, 1);
            equal(ok.profile.daily.goals.progress.discover, 1);
            const fail = settlementProfile(createProfile(), { ...base, reason: 'failure', materials: { metal: 5 } }, run, '2026-12-20');
            equal(fail.profile.daily.goals.progress.runs, 0);
            equal(fail.profile.daily.goals.progress.harvest, 0);
            equal(fail.profile.daily.goals.progress.discover, 0);
            const stale = settlementProfile(createProfile(), { ...base, reason: 'extract', materials: { metal: 10 } }, run, null);
            assert(stale.profile.daily.goals.day === '' || stale.profile.daily.goals.day === '2026-12-20');
        }],
        ['R0 build spends temporary supply only and never deducts carried cargo', () => {
            const run = fixture(catalog, 'r0-ledger');
            run.temporary.metal = 500; run.temporary.wood = 500; run.temporary.crystal = 500;
            run.cargo.materials = { metal: 50, wood: 0, crystal: 0, herb: 0 };
            const beforeMetal = run.temporary.metal;
            assert(commandRun(run, { type: 'build', slotId: 's0', kind: 'arrow' }, catalog).ok, 'build');
            equal(run.cargo.materials.metal, 50, 'cargo metal untouched');
            assert(run.temporary.metal < beforeMetal, 'construction paid from temporary supply');
        }],
        ['R0 extract enters extractDefense and succeeds after 12s survival', () => {
            const run = fixture(catalog, 'r0-extract'); fourArrows(run, catalog); run.towers.forEach(t => { t.damage *= 5; });
            commandRun(run, { type: 'start' }, catalog); stepRun(run, 30, catalog);
            assert(commandRun(run, { type: 'extract' }, catalog).ok, 'request extract');
            equal(run.phase, 'extractDefense', 'enters extractDefense');
            stepRun(run, 720, catalog);
            assert(run.terminalLocked && run.result?.reason === 'extract', 'extract succeeds after 12s');
        }],
        ['R1 all zones auto-active at start; platform unlock and hero stationing work cleanly', () => {
            const layout = { ...ruleTestLayout('ruins'), sceneId: 'scene-ruins' };
            const profile = createProfile(); profile.progress.runs = 3; profile.progress.tutorial = 4;
            const run = createRun({ id: 'test:r1-r2', seed: 'r1-r2', pointId: 'ruins', catalog, layout, profile, stats: deriveHome(profile), hero: deriveHero(profile) });
            // 新设定：全部采集器开局即预置并同时激活，无需切换/建造。
            assert(run.zones.every(z => z.active), 'all zones active at start');
            assert(run.collectors.every(c => c.active), 'all collectors active at start');
            equal(commandRun(run, { type: 'selectZone', zoneId: 'zone-flank' }, catalog).error, 'ALREADY_ACTIVE', 'already active zone rejects switch');
            const lockedSlot = run.slots.find(s => s.locked);
            if (lockedSlot) {
                // 开放战场：未解锁分区不再拦截建塔；解锁平台仅扣局内补给（分区开采用途）。
                assert(commandRun(run, { type: 'unlockPlatform', zoneId: lockedSlot.zoneId }, catalog).ok, 'unlock platform');
                assert(commandRun(run, { type: 'build', slotId: lockedSlot.id, kind: 'arrow' }, catalog).ok, 'build after unlock');
            }
            assert(commandRun(run, { type: 'stationHero', anchorId: 'anchor-flank' }, catalog).ok, 'station hero');
        }],
        ['R1 districts: free open-field placement, harvest order, sealed site cannot be re-mined, destroyed zone does not stall choice', () => {
            const layout = { ...ruleTestLayout('ruins'), sceneId: 'scene-ruins' };
            const profile = createProfile(); profile.progress.runs = 3; profile.progress.tutorial = 4;
            const run = createRun({ id: 'test:r1-district', seed: 'r1-district', pointId: 'ruins', catalog, layout, profile, stats: deriveHome(profile), hero: deriveHero(profile) });
            assert(run.zonesEnabled, 'real scene enables districts');
            equal(run.zones.length, 3, 'three resource zones');
            const near = run.zones.find(z => z.id === 'zone-near');
            const flank = run.zones.find(z => z.id === 'zone-flank');
            const relic = run.zones.find(z => z.id === 'zone-relic');
            // 新设定：三个采集区开局全部预置并同时开采，无需解锁/切换/建造。
            assert(near.active && flank.active && relic.active, 'all three zones active at start');
            assert(run.collectors.length === 3, 'all three collectors prebuilt');

            // 顺序 A：近端已开放平台起手建塔
            const nearSlot = run.slots.find(s => s.zoneId === 'zone-near');
            assert(nearSlot && commandRun(run, { type: 'build', slotId: nearSlot.id, kind: 'arrow' }, catalog).ok, 'order A: build on near platform');

            // 开放战场：画布外落点拒绝且不扣费；画布内空地自由落点可建
            const metalBefore = run.temporary.metal;
            equal(commandRun(run, { type: 'build', x: 10, y: 500, kind: 'arrow' }, catalog).error, 'OUT_OF_BUILD_ZONE', 'out of bounds rejects');
            equal(run.temporary.metal, metalBefore, 'rejected placement spends no supply');
            assert(commandRun(run, { type: 'build', x: 950, y: 300, kind: 'arrow' }, catalog).ok, 'open middle free placement accepted');

            // 未解锁分区不再拦截建塔；解锁平台仍扣局内补给（分区开采用途）
            const flankSlot = run.slots.find(s => s.zoneId === 'zone-flank');
            const woodBefore = run.temporary.wood;
            assert(commandRun(run, { type: 'unlockPlatform', zoneId: 'zone-flank' }, catalog).ok, 'unlock flank platform');
            assert(run.temporary.wood < woodBefore, 'platform repair spent temporary supply');
            assert(commandRun(run, { type: 'build', slotId: flankSlot.id, kind: 'arrow' }, catalog).ok, 'order B: build flank after platform repair');

            // 新设定：三个采集区同时推进采集，全部结项后统一收工
            run.phase = 'defense';
            const metalBeforeStep = (run.cargo.materials.metal || 0);
            for (const col of run.collectors) col.progress = 1;
            assert(commandRun(run, { type: 'close' }, catalog).ok, 'close all active collectors at once');
            assert((run.cargo.materials.metal || 0) > metalBeforeStep, 'simultaneous harvest credits cargo');
            assert(run.collectors.every(c => c.closed), 'all collectors closed together');

            // 毁坏区：采集器耐久归零 → destroyed 状态，不卡收工窗口
            const relicCollector = run.collectors.find(c => c.id === relic.collectorId);
            relicCollector.hp = 0;
            syncZoneStates(run);
            assert(relic.destroyed && !relic.active, 'destroyed zone carries destroyed state');

            run.enemies = []; run.wave.queue = [];
            run.nextWaveTick = Number.MAX_SAFE_INTEGER; run.batchWaveIndex = 999;
            for (const col of run.collectors) col.hp = 0;
            syncZoneStates(run);
            stepRun(run, 1, catalog);
            equal(run.phase, 'choice', 'destroyed sites still open the choice window');
        }],
        ['R2 hero stationing: free district point binds zone, invalid spots and absent hero rejected', () => {
            const profile = createProfile(); profile.progress.runs = 3; profile.progress.tutorial = 4;
            const sceneLayout = {
                ...ruleTestLayout('ruins'),
                sceneId: 'scene-ruins',
                core: { x: 1580, y: 540 }
            };
            const run = createRun({ id: 'test:r2-station', seed: 'r2-station', pointId: 'ruins', catalog, layout: sceneLayout, profile, stats: deriveHome(profile), hero: deriveHero(profile) });

            // 驻守：合法区内自由落点绑定分区
            run.phase = 'prepare';
            assert(commandRun(run, { type: 'stationHero', x: 450, y: 500 }, catalog).ok, 'free station inside district');
            equal(run.hero.zoneId, 'zone-near', 'free station binds near zone');
            assert(commandRun(run, { type: 'stationHero', x: 100, y: 500 }, catalog).ok, 'open-field free station accepted');
            equal(run.hero.zoneId, 'free', 'free-form station binds no district');
            equal(commandRun(run, { type: 'stationHero', x: 600, y: 540 }, catalog).error, 'INVALID_STATION_POINT', 'collector spot rejected');
            equal(commandRun(run, { type: 'stationHero', x: 1580, y: 540 }, catalog).error, 'INVALID_STATION_POINT', 'core spot rejected');
            assert(commandRun(run, { type: 'stationHero', anchorId: 'anchor-flank' }, catalog).ok, 'anchor station accepted');

            // 离场探索期间驻守与技能入口按缺席禁用
            run.heroPresent = false;
            equal(commandRun(run, { type: 'stationHero', anchorId: 'anchor-relic' }, catalog).error, 'HERO_ABSENT', 'absent hero rejected from station');
            equal(commandRun(run, { type: 'skill' }, catalog).error, 'HERO_ABSENT', 'absent hero rejected from skill');
        }],
        ['R5-C open-field spawn band: ground/flying/elite enter left band, split child inherits point', () => {
            const layout = { ...ruleTestLayout('ruins'), sceneId: 'scene-ruins' };
            const profile = createProfile(); profile.progress.runs = 3; profile.progress.tutorial = 4;
            const run = createRun({ id: 'test:r5-c', seed: 'r5-c', pointId: 'ruins', catalog, layout, profile, stats: deriveHome(profile), hero: deriveHero(profile) });
            run.phase = 'defense';
            const context = contextFor(run, catalog);
            const wave = [
                { kind: 'bone_walker', index: 0 },
                { kind: 'bone_walker', index: 1 },
                { kind: 'bone_walker', index: 2 },
                { kind: 'blight_moth', index: 3 },
                { kind: 'shield_guard', index: 4, elite: true }
            ];
            // 真实节拍：敌人按间距逐个进场，每次 spawnDue 只排空一个待出生条目；
            // 纵向槽位必须用持久序号散布，不能在每次调用时重置计数。
            for (const entry of wave) {
                run.wave.queue = [{ ...entry, due: 0, waveId: 1 }];
                spawnDue(run, catalog, context);
            }
            equal(run.enemies.length, 5, 'five enemies spawned');
            for (const e of run.enemies) {
                assert(Math.abs(e.x - 50) <= 1, `left band x≈50: ${e.x}`);
                assert(e.y >= 240 && e.y <= 900, `band y in [240,900]: ${e.y}`);
            }
            const ys = run.enemies.map(e => e.y);
            assert(new Set(ys).size >= 3, 'band y spreads across entries');
            assert(Math.max(...ys) - Math.min(...ys) >= 240, 'band y spans a wide vertical range, not clustered at the top');

            // 分裂体继承父级落点，不携带旧路线字段
            run.enemies = [];
            run.wave.queue = [{ kind: 'bone_walker', due: 0, waveId: 1, index: 5, splitChild: true, x: 500, y: 500 }];
            spawnDue(run, catalog, context);
            const child = run.enemies[0];
            assert(child, 'split child spawned');
            equal([child.x, child.y], [500, 500], 'split child inherits parent point');
            assert(!('route' in child) && !('waypoint' in child) && !('pathProgress' in child), 'no legacy route cursor');
        }],
        ['R5-D rift pre-draws its extra affix layer and infiltrates from both bands', () => {
            const layout = { ...ruleTestLayout('rift'), sceneId: 'scene-rift' };
            const profile = createProfile(); profile.progress.runs = 3; profile.progress.tutorial = 4;
            const run = createRun({ id: 'test:r5-d', seed: 'r5-d', pointId: 'rift', catalog, layout, profile, stats: deriveHome(profile), hero: deriveHero(profile) });
            // 点位额外词缀层：开局按配置预抽一层（仍受三层上限约束）。
            assert((run.affixes || []).length >= 1, 'rift pre-draws one extra affix layer');
            run.phase = 'defense';
            const context = contextFor(run, catalog);
            for (let i = 0; i < 12; i += 1) {
                run.wave.queue = [{ kind: 'rift_spawn', due: 0, waveId: 1, index: i }];
                spawnDue(run, catalog, context);
            }
            const xs = run.enemies.map(e => e.x);
            assert(xs.some(x => Math.abs(x - 50) <= 1), 'left band infiltrator present');
            assert(xs.some(x => Math.abs(x - 1870) <= 1), 'right band infiltrator present');
        }],
        ['R5-E stability score discounts damaged towers and off-coverage towers', () => {
            const layout = { ...ruleTestLayout('ruins'), sceneId: 'scene-ruins' };
            const profile = createProfile(); profile.progress.runs = 3; profile.progress.tutorial = 4;
            const run = createRun({ id: 'test:r5-e', seed: 'r5-e', pointId: 'ruins', catalog, layout, profile, stats: deriveHome(profile), hero: deriveHero(profile) });
            commandRun(run, { type: 'build', slotId: 's0', kind: 'arrow' }, catalog);
            const tower = run.towers[0];
            const full = estimateStability(run, catalog).score;
            tower.hp = Math.max(1, Math.round(tower.maxHp * .25));
            const damaged = estimateStability(run, catalog).score;
            assert(damaged < full, 'damaged tower lowers stability score');
            tower.x = 120; tower.y = 120;
            const off = estimateStability(run, catalog).score;
            assert(off <= damaged + 1e-9, 'off-coverage tower does not raise score');
        }],
        ['R6-A auto fallback builds an arrow when the defense line is empty', () => {
            const run = fixture(catalog, 'r6-a');
            enterAutoDefense(run);
            run.temporary = { metal: 100, wood: 60, crystal: 30 };
            const before = run.towers.length;
            const res = planAuto(run, catalog);
            assert(res.ok, 'auto plan ok');
            const build = res.actions.find(a => a.type === 'build');
            assert(build && build.towerKind === 'arrow', 'fallback arrow queued');
            assert(run.towers.length === before + 1 && run.towers.at(-1).kind === 'arrow', 'arrow built on an empty line');
        }],
        ['R6-B auto fallback adds a repair tower when firepower exists but no repair', () => {
            const run = fixture(catalog, 'r6-b');
            for (const slot of run.slots.slice(0, 2)) {
                assert(commandRun(run, { type: 'build', slotId: slot.id, kind: 'arrow' }, catalog).ok, 'arrow build');
            }
            for (const tower of run.towers) { tower.level = 3; tower.maxHp = tower.hp = 384; }
            enterAutoDefense(run);
            run.temporary = { metal: 100, wood: 60, crystal: 30 };
            const res = planAuto(run, catalog);
            const build = res.actions.find(a => a.type === 'build');
            assert(build && build.towerKind === 'repair', 'repair tower queued for a repair-less line');
            assert(run.towers.some(t => t.kind === 'repair'), 'repair tower built');
        }],
        ['R6-C auto fallback does not build without temporary materials', () => {
            const run = fixture(catalog, 'r6-c');
            enterAutoDefense(run);
            run.temporary = { metal: 0, wood: 0, crystal: 0 };
            const res = planAuto(run, catalog);
            assert(res.ok, 'auto plan ok');
            assert(!res.actions.some(a => a.type === 'build'), 'no build queued when materials are empty');
            assert(run.towers.length === 0, 'no tower built');
        }],
        ['R6-D elite multipliers come from balance config, not hard-coded', () => {
            const run = fixture(catalog, 'r6-d');
            run.phase = 'defense';
            const context = contextFor(run, catalog);
            const mul = catalog.balance;
            const base = catalog.balance.enemies.find(e => e.kind === 'bone_walker');
            run.wave.queue = [{ kind: 'bone_walker', elite: false, due: 0, waveId: 1, index: 0 }];
            spawnDue(run, catalog, context);
            const normal = run.enemies[0];
            run.wave.queue = [{ kind: 'bone_walker', elite: true, due: 0, waveId: 1, index: 1 }];
            spawnDue(run, catalog, context);
            const elite = run.enemies[1];
            assert(elite && elite.elite, 'elite flagged');
            assert(Math.abs(elite.maxHp - base.hp * mul.eliteHpMultiplier) < 1e-9, 'elite hp uses eliteHpMultiplier');
            assert(Math.abs(elite.damage - base.damage * mul.eliteDamageMultiplier) < 1e-9, 'elite damage uses eliteDamageMultiplier');
            assert(Math.abs(normal.maxHp - base.hp) < 1e-9 && Math.abs(normal.damage - base.damage) < 1e-9, 'normal keeps base stats');
        }],
        ['R6-E ground elite charges at range, dash step above normal speed', () => {
            const run = fixture(catalog, 'r6-e1');
            run.phase = 'defense';
            const context = contextFor(run, catalog);
            run.wave.queue = [{ kind: 'shield_guard', elite: true, due: 0, waveId: 1, index: 0 }];
            spawnDue(run, catalog, context);
            const elite = run.enemies[0];
            run.tick = 0;
            const x0 = elite.x, y0 = elite.y;
            moveEnemies(run, context);
            assert(elite.chargeUntil > run.tick, 'charge window armed at range');
            assert(elite.chargeReadyTick === run.tick + catalog.balance.eliteCharge.interval, 'next charge scheduled after interval');
            const moved = Math.hypot(elite.x - x0, elite.y - y0);
            const normalStep = elite.speed / 60;
            assert(moved > normalStep * 1.2, `dash step ${moved.toFixed(2)} above normal ${normalStep.toFixed(2)}`);
        }],
        ['R6-F elite does not charge at point-blank range or when flying', () => {
            const run = fixture(catalog, 'r6-f1');
            run.phase = 'defense';
            const context = contextFor(run, catalog);
            run.wave.queue = [{ kind: 'shield_guard', elite: true, due: 0, waveId: 1, index: 0 }];
            spawnDue(run, catalog, context);
            const close = run.enemies[0];
            close.x = run.core.x - 80; close.y = run.core.y;
            close.lastX = close.x; close.lastY = close.y;
            run.tick = 0;
            moveEnemies(run, context);
            assert(close.chargeUntil === 0, 'no charge at point-blank');
            const flyRun = fixture(catalog, 'r6-f2');
            flyRun.phase = 'defense';
            const flyContext = contextFor(flyRun, catalog);
            flyRun.wave.queue = [{ kind: 'blight_moth', elite: true, due: 0, waveId: 1, index: 1 }];
            spawnDue(flyRun, catalog, flyContext);
            const flyer = flyRun.enemies[0];
            assert(flyer.flying, 'flying elite');
            moveEnemies(flyRun, flyContext);
            assert(flyer.chargeUntil === 0, 'flying elite does not charge');
        }],
        ['P1-B collector slots: all prebuilt and active by map, no player placement needed', () => {
            const layout = {
                ...ruleTestLayout('ruins'), sceneId: 'scene-ruins',
                collectorSlots: [
                    { id: 'slot-metal', x: 1330, y: 400, kind: 'metal' },
                    { id: 'slot-crystal', x: 1330, y: 560, kind: 'crystal' },
                    { id: 'slot-wood', x: 1330, y: 720, kind: 'wood' }
                ],
                collectors: [{ id: 'collector:slot-metal', x: 1330, y: 400, kind: 'metal' }]
            };
            const profile = createProfile(); profile.progress.runs = 3; profile.progress.tutorial = 4;
            const run = createRun({ id: 'test:p1-b', seed: 'p1-b', pointId: 'ruins', catalog, layout, profile, stats: deriveHome(profile), hero: deriveHero(profile) });
            equal(run.collectors.length, 3, 'all three collectors prebuilt by map');
            assert(run.collectors.every(c => c.active), 'all collectors active at start');
            const metal = run.collectors.find(c => c.slotId === 'slot-metal');
            equal(metal.kind, 'metal', 'metal collector kind');
            equal(metal.x, 1330, 'prebuilt collector inherits slot x');
            equal(metal.y, 400, 'prebuilt collector inherits slot y');
            const wood = run.collectors.find(c => c.slotId === 'slot-wood');
            assert(wood, 'wood collector prebuilt');
            equal(wood.x, 1330, 'wood collector inherits slot x');
            equal(wood.y, 720, 'wood collector inherits slot y');
            equal(wood.zoneId, 'zone-relic', 'wood links relic zone');
            const relic = run.zones.find(z => z.id === 'zone-relic');
            equal(relic.collectorId, wood.id, 'relic zone links prebuilt collector');

            // 槽位已全部占用：无需也不能再手动放置采集器
            assert(run.collectorSlots.every(s => s.occupied), 'all slots occupied at start');
            equal(commandRun(run, { type: 'placeCollector', slotId: 'slot-wood' }, catalog).error, 'SLOT_OCCUPIED', 'prebuilt slot rejects placement');
            equal(commandRun(run, { type: 'placeCollector', slotId: 'slot-missing' }, catalog).error, 'SLOT_NOT_FOUND', 'unknown slot rejects');
        }],
        ['P2-B three-scene slots pair zones positionally and prebuild all collectors per map', () => {
            const cases = {
                forest: { kinds: ['wood', 'herb', 'wood'], zones: ['zone-edge', 'zone-grove', 'zone-canopy'] },
                library: { kinds: ['metal', 'crystal', 'crystal'], zones: ['zone-hall', 'zone-archive', 'zone-vault'] },
                rift: { kinds: ['crystal', 'metal', 'crystal'], zones: ['zone-anchor', 'zone-breach', 'zone-abyss'] }
            };
            const slotY = [400, 560, 720];
            for (const [pointId, cfg] of Object.entries(cases)) {
                const profile = createProfile(); profile.progress.runs = 3; profile.progress.tutorial = 4;
                const layout = {
                    ...ruleTestLayout(pointId), sceneId: 'scene-' + pointId,
                    collectorSlots: cfg.kinds.map((kind, i) => ({ id: `slot-${i}`, x: 1330, y: slotY[i], kind })),
                    collectors: [{ id: `collector:slot-0`, x: 1330, y: slotY[0], kind: cfg.kinds[0] }]
                };
                const run = createRun({ id: 'test:p2-b-' + pointId, seed: 'p2-b-' + pointId, pointId, catalog, layout, profile, stats: deriveHome(profile), hero: deriveHero(profile) });
                equal(run.collectors.length, 3, pointId + ' all collectors prebuilt');
                assert(run.collectors.every(c => c.active), pointId + ' all collectors active');
                cfg.kinds.forEach((kind, i) => {
                    equal(run.zones[i].resourceKind, kind, `${pointId} zone ${i} kind`);
                    equal(run.collectorSlots[i].zoneId, cfg.zones[i], `${pointId} slot ${i} zone`);
                    equal(run.collectors[i].kind, kind, `${pointId} collector ${i} inherits map kind`);
                });
                const side = run.collectors.find(c => c.slotId === 'slot-1');
                equal(side.zoneId, cfg.zones[1], pointId + ' side collector links zone');
            }
        }],
        ['R3 arrow/frost specializations: two mutually exclusive branches, role stats and combat effects', () => {
            const growTo = (run, slotId, kind, specialization) => {
                assert(commandRun(run, { type: 'build', slotId, kind }, catalog).ok, `build ${kind}`);
                assert(commandRun(run, { type: 'upgrade', slotId }, catalog).ok, 'upgrade lv2');
                return commandRun(run, { type: 'upgrade', slotId, specialization }, catalog);
            };
            const foe = (id, x, y, elite = false) => ({ id, kind: 'bone_walker', x, y, hp: 100, maxHp: 100, armor: 0, shield: 0, speed: 0, damage: 1, range: 20, attackCooldown: 60, cooldown: 60, dying: false, deathAge: 0, bornTick: 0, thief: false, elite, flying: false, slow: 0, slowUntil: 0 });

            // 箭塔 · 穿透弩：线列覆盖、射程外扩、破甲
            const pierceRun = fixture(catalog, 'r3-pierce');
            assert(growTo(pierceRun, 's0', 'arrow', 'pierce_crossbow').ok, 'pierce lv3');
            const pierce = pierceRun.towers[0];
            equal(pierce.specialization, 'pierce_crossbow', 'pierce applied');
            assert(pierce.range >= 510, 'pierce extended range');
            pierceRun.phase = 'defense';
            pierceRun.enemies = [foe('p1', 500, 390), foe('p2', 560, 390), foe('p3', 620, 390)];
            stepRun(pierceRun, 120, catalog);
            assert(pierceRun.enemies.filter(e => e.hp < 100).length >= 2, 'pierce hits a line of enemies');

            // 箭塔 · 连射哨塔：短装填、对空，单发较低
            const rapidRun = fixture(catalog, 'r3-rapid');
            assert(growTo(rapidRun, 's1', 'arrow', 'rapid_sentry').ok, 'rapid lv3');
            const rapid = rapidRun.towers[0];
            equal(rapid.specialization, 'rapid_sentry', 'rapid applied');
            assert(rapid.flying === true, 'rapid keeps air capability');
            assert(rapid.attackCooldown < pierce.attackCooldown, 'rapid shorter cooldown');
            assert(rapid.damage < pierce.damage, 'rapid lower single-target damage');

            // 冰霜 · 寒潮：群体减速覆盖 150 范围
            const waveRun = fixture(catalog, 'r3-wave');
            waveRun.temporary.wood = 200; waveRun.temporary.crystal = 50;
            assert(growTo(waveRun, 's2', 'frost', 'cold_wave').ok, 'cold wave lv3');
            const wave = waveRun.towers[0];
            equal(wave.specialization, 'cold_wave', 'cold wave applied');
            equal(wave.aoeRadius, 150, 'cold wave group radius');
            waveRun.phase = 'defense';
            waveRun.enemies = [foe('w1', 980, 390), foe('w2', 1040, 390), foe('w3', 1100, 390)];
            stepRun(waveRun, 120, catalog);
            assert(waveRun.enemies.filter(e => e.slowUntil > 0).length >= 2, 'cold wave slows a group');

            // 冰霜 · 冰封：高威胁单体强控，精英减速上限 55%、普通 75%
            const freezeRun = fixture(catalog, 'r3-freeze');
            freezeRun.temporary.wood = 200; freezeRun.temporary.crystal = 50;
            assert(growTo(freezeRun, 's3', 'frost', 'deep_freeze').ok, 'deep freeze lv3');
            const freeze = freezeRun.towers[0];
            equal(freeze.specialization, 'deep_freeze', 'deep freeze applied');
            assert(freeze.range >= 460, 'deep freeze extended range');
            freezeRun.phase = 'defense';
            freezeRun.enemies = [foe('f1', 1230, 390, true), foe('f2', 1290, 390, false)];
            stepRun(freezeRun, 120, catalog);
            const elite = freezeRun.enemies.find(e => e.elite);
            const normal = freezeRun.enemies.find(e => !e.elite);
            assert(elite.slow <= 0.55 + 1e-9, 'elite slow capped at 55%');
            assert(normal.slow <= 0.75 + 1e-9, 'normal slow capped at 75%');
        }],
        ['R3 specialization guards and batch continuation: no off-branch spec, loop preserves towers', () => {
            const guard = fixture(catalog, 'r3-guard');
            assert(commandRun(guard, { type: 'build', slotId: 's0', kind: 'arrow' }, catalog).ok, 'build arrow');
            equal(commandRun(guard, { type: 'upgrade', slotId: 's0', specialization: 'rapid_sentry' }, catalog).error, 'INVALID_SPECIALIZATION', 'spec only eligible at lv3');
            assert(commandRun(guard, { type: 'upgrade', slotId: 's0' }, catalog).ok, 'arrow lv2');
            equal(commandRun(guard, { type: 'upgrade', slotId: 's0', specialization: 'not_a_spec' }, catalog).error, 'INVALID_SPECIALIZATION', 'unknown spec rejected');
            assert(commandRun(guard, { type: 'upgrade', slotId: 's0', specialization: 'pierce_crossbow' }, catalog).ok, 'legal pierce at lv3');
            equal(commandRun(guard, { type: 'upgrade', slotId: 's0', specialization: 'rapid_sentry' }, catalog).error, 'MAX_LEVEL', 'lv3 cannot take another branch');

            // 闭环：选择继续下一批，深度+1、抽一次词缀/遗物，已建塔保留
            const loop = fixture(catalog, 'r3-loop');
            commandRun(loop, { type: 'build', slotId: 's1', kind: 'arrow' }, catalog);
            const towerBefore = loop.towers.length;
            loop.phase = 'choice';
            const depthBefore = loop.depth;
            assert(commandRun(loop, { type: 'continue' }, catalog).ok, 'continue to next batch');
            equal(loop.depth, depthBefore + 1, 'depth advances once on continue');
            equal(loop.towers.length, towerBefore, 'towers preserved across batch');
            assert((loop.affixes || []).length > 0, 'one affix drawn for the new batch');
            equal(loop.phase, 'relicChoice', 'enters relic choice after continue');
        }],
        ['R4 cannon/repair/amp specializations: both branches and role stats', () => {
            const growTo = (run, slotId, kind, specialization) => {
                assert(commandRun(run, { type: 'build', slotId, kind }, catalog).ok, `build ${kind}`);
                assert(commandRun(run, { type: 'upgrade', slotId }, catalog).ok, 'upgrade lv2');
                return commandRun(run, { type: 'upgrade', slotId, specialization }, catalog);
            };
            const foe = (id, x, y) => ({ id, kind: 'bone_walker', x, y, hp: 100, maxHp: 100, armor: 0.4, shield: 0, speed: 0, damage: 1, range: 20, attackCooldown: 60, cooldown: 60, dying: false, deathAge: 0, bornTick: 0, thief: false, elite: false, flying: false, slow: 0, slowUntil: 0 });
            const rich = run => { run.temporary.metal = 1000; run.temporary.wood = 1000; run.temporary.crystal = 1000; };

            // 炮塔 · 碎甲炮：小溅射、破甲削甲
            const breakerRun = fixture(catalog, 'r4-breaker'); rich(breakerRun);
            assert(growTo(breakerRun, 's0', 'cannon', 'armor_breaker').ok, 'armor_breaker');
            const breaker = breakerRun.towers[0];
            equal(breaker.aoeRadius, 70, 'armor_breaker smaller radius');
            breakerRun.phase = 'defense';
            breakerRun.enemies = [foe('b1', 500, 390), foe('b2', 560, 390)].map(e => ({ ...e, hp: 400, maxHp: 400 }));
            stepRun(breakerRun, 120, catalog);
            const shredded = breakerRun.enemies.find(e => e.armorShredded);
            assert(shredded, 'armor_breaker shreds armor');

            // 炮塔 · 震荡迫击炮：广域溅射、震荡减速敌群
            const mortarRun = fixture(catalog, 'r4-mortar'); rich(mortarRun);
            assert(growTo(mortarRun, 's1', 'cannon', 'shock_mortar').ok, 'shock_mortar');
            const mortar = mortarRun.towers[0];
            equal(mortar.aoeRadius, 145, 'shock_mortar wide radius');
            mortarRun.phase = 'defense';
            mortarRun.enemies = [foe('m1', 500, 390), foe('m2', 560, 390)];
            stepRun(mortarRun, 120, catalog);
            assert(mortarRun.enemies.filter(e => (e.slow || 0) >= 0.4 && e.slowUntil > 0).length >= 1, 'shock mortar slows the group');

            // 修理塔 · 稳态维修站：高维修、高耐久、半径收缩
            const steadyRun = fixture(catalog, 'r4-steady'); rich(steadyRun);
            assert(growTo(steadyRun, 's2', 'repair', 'steady_repair').ok, 'steady_repair');
            const steady = steadyRun.towers[0];
            assert(steady.repair > 15, 'steady repair boosted');
            assert(steady.maxHp >= 400, 'steady self durability boosted');
            assert(steady.range < 480, 'steady radius shrinks');

            // 修理塔 · 抢修枢纽：广域救火、基础维修降至 80%
            const droneRun = fixture(catalog, 'r4-drone'); rich(droneRun);
            assert(growTo(droneRun, 's3', 'repair', 'emergency_drone').ok, 'emergency_drone');
            const drone = droneRun.towers[1] || droneRun.towers[0];
            assert(drone.range > 550, 'emergency_drone expanded range');
            assert(drone.repair < steady.repair, 'emergency drone lower base repair');

            // 增幅塔 · 速采共鸣塔：极限采集提速、无火力鼓舞、半径收缩
            const rapidAmpRun = fixture(catalog, 'r4-rapid-amp'); rich(rapidAmpRun);
            assert(growTo(rapidAmpRun, 's4', 'amp', 'rapid_amp').ok, 'rapid_amp');
            const rapidAmp = rapidAmpRun.towers[0];
            equal(rapidAmp.harvest, 0.75, 'rapid_amp harvest');
            equal(rapidAmp.amp, 0, 'rapid_amp no damage aura');

            // 增幅塔 · 广域增幅塔：广域覆盖、圈内火力 +12%、采集增幅 42%
            const wideRun = fixture(catalog, 'r4-wide-amp'); rich(wideRun);
            assert(growTo(wideRun, 's5', 'amp', 'wide_amp').ok, 'wide_amp');
            const wide = wideRun.towers[0];
            equal(wide.harvest, 0.42, 'wide_amp harvest');
            assert(wide.amp >= 0.12, 'wide_amp damage aura');

            // 预置模块塔保留既有形态，不能领取 R4 专精分支
            const moduleRun = fixture(catalog, 'r4-module-spec'); rich(moduleRun);
            moduleRun.modules.push({ id: 'm1', definitionId: 'skycannon', state: 'carried' });
            assert(commandRun(moduleRun, { type: 'deploy', slotId: 's0', moduleId: 'm1' }, catalog).ok, 'deploy module');
            equal(commandRun(moduleRun, { type: 'upgrade', slotId: 's0', specialization: 'armor_breaker' }, catalog).error, 'INVALID_SPECIALIZATION', 'module tower cannot take spec');
        }],
        ['R7 sorcery specializations: arcane smiter vs arcane gatling, mutually exclusive role stats', () => {
            const growTo = (run, slotId, kind, specialization) => {
                assert(commandRun(run, { type: 'build', slotId, kind }, catalog).ok, `build ${kind}`);
                assert(commandRun(run, { type: 'upgrade', slotId }, catalog).ok, 'upgrade lv2');
                return commandRun(run, { type: 'upgrade', slotId, specialization }, catalog);
            };
            const rich = run => { run.temporary.metal = 1000; run.temporary.wood = 1000; run.temporary.crystal = 1000; };

            // 秘典重击：聚能单体，高伤、远射程、装填变慢
            const smiterRun = fixture(catalog, 'r7-smiter'); rich(smiterRun);
            assert(growTo(smiterRun, 's0', 'sorcery', 'arcane_smiter').ok, 'arcane_smiter lv3');
            const smiter = smiterRun.towers[0];
            equal(smiter.specialization, 'arcane_smiter', 'smiter applied');
            assert(smiter.flying === true, 'smiter keeps air capability');
            assert(smiter.range >= 450, 'smiter extended range');

            // 咒珠连弹：高频对空，短装填、单发低伤、射程略缩
            const gatlingRun = fixture(catalog, 'r7-gatling'); rich(gatlingRun);
            assert(growTo(gatlingRun, 's1', 'sorcery', 'arcane_gatling').ok, 'arcane_gatling lv3');
            const gatling = gatlingRun.towers[0];
            equal(gatling.specialization, 'arcane_gatling', 'gatling applied');
            assert(gatling.flying === true, 'gatling keeps air capability');

            // 两分支角色互换：重击单发高 / 射程远 / 装填慢；连弹单发低 / 装填快
            assert(smiter.damage > gatling.damage, 'smiter higher single-target damage');
            assert(gatling.attackCooldown < smiter.attackCooldown, 'gatling shorter cooldown');
            assert(smiter.range > gatling.range, 'smiter longer range');

            // 互斥守卫：未知专精被拒，三级后不能再换分支
            const guard = fixture(catalog, 'r7-guard'); rich(guard);
            assert(commandRun(guard, { type: 'build', slotId: 's0', kind: 'sorcery' }, catalog).ok, 'build sorcery');
            assert(commandRun(guard, { type: 'upgrade', slotId: 's0' }, catalog).ok, 'sorcery lv2');
            equal(commandRun(guard, { type: 'upgrade', slotId: 's0', specialization: 'not_a_spec' }, catalog).error, 'INVALID_SPECIALIZATION', 'unknown spec rejected');
            assert(commandRun(guard, { type: 'upgrade', slotId: 's0', specialization: 'arcane_smiter' }, catalog).ok, 'legal smiter at lv3');
            equal(commandRun(guard, { type: 'upgrade', slotId: 's0', specialization: 'arcane_gatling' }, catalog).error, 'MAX_LEVEL', 'lv3 cannot take another branch');
        }],
        ['R4 forest/library/rift zones and map mechanics work cleanly', () => {
            const profile = createProfile(); profile.progress.runs = 3; profile.progress.tutorial = 4;
            for (const [pointId, expectedKind] of [['forest', 'forest_purify'], ['library', 'library_resonance'], ['rift', 'rift_stabilizer']]) {
                const layout = { ...ruleTestLayout(pointId), sceneId: 'scene-' + pointId };
                const run = createRun({ id: 'test:r4-' + pointId, seed: 'r4-' + pointId, pointId, catalog, layout, profile, stats: deriveHome(profile), hero: deriveHero(profile) });
                assert(run.zonesEnabled && run.zones.length === 3, pointId + ' has 3 zones');
                equal(run.mapMechanic?.kind, expectedKind, pointId + ' mechanic kind');
                assert(commandRun(run, { type: 'build', slotId: 's0', kind: 'arrow' }, catalog).ok, pointId + ' build');
                const hpBefore = run.towers[0].hp;
                assert(commandRun(run, { type: 'activateMapMechanic' }, catalog).ok, pointId + ' activate mechanic');
                assert(run.mapMechanic.activeTicks > 0, pointId + ' mechanic active');
                if (pointId === 'forest') {
                    stepRun(run, 120, catalog);
                    equal(run.towers[0].hp, hpBefore, 'forest purify stops poison dps');
                }
            }
        }],
        ['R4 blacksmith and hunter garrison mechanics differ locally by station position', () => {
            const profile = createProfile(); profile.progress.runs = 3; profile.progress.tutorial = 4;
            profile.heroes.second = { level: 1, equipment: [0, 0, 0], injury: 0 };
            profile.heroes.third = { level: 1, equipment: [0, 0, 0], injury: 0 };
            const layout = { ...ruleTestLayout('ruins'), sceneId: 'scene-ruins' };

            const smithRun = createRun({ id: 'test:r4-smith', seed: 'r4-smith', pointId: 'ruins', catalog, layout, profile, stats: deriveHome(profile), hero: deriveHero(profile, 'second') });
            assert(commandRun(smithRun, { type: 'build', slotId: 's0', kind: 'arrow' }, catalog).ok, 'smith build');
            smithRun.towers[0].x = smithRun.heroAnchors[0].x + 20;
            smithRun.towers[0].y = smithRun.heroAnchors[0].y;
            smithRun.towers[0].hp = Math.floor(smithRun.towers[0].maxHp * 0.5);
            smithRun.towers[0].corrosion = 0.2;
            // 圈外另一座受损塔，铁匠被动不应跨区维修
            smithRun.towers.push({ id: 't-far', kind: 'arrow', level: 1, slotId: 's1', x: 1200, y: 690, damage: 10, maxHp: 180, hp: 60, corrosion: 0.2, range: 440, attackCooldown: 60, cooldown: 0, hitTick: -1, attackTick: -1, createdTick: 0 });
            const smithHpBefore = smithRun.towers[0].hp;
            const farHpBefore = smithRun.towers[1].hp;
            smithRun.phase = 'defense';
            stepRun(smithRun, 60, catalog);
            assert(smithRun.towers[0].hp > smithHpBefore, 'smith passive repairs nearby tower');
            equal(smithRun.towers[0].corrosion, 0, 'smith passive clears corrosion');
            equal(smithRun.towers[1].hp, farHpBefore, 'smith does not repair out-of-range tower');
            equal(smithRun.towers[1].corrosion, 0.2, 'smith corrosion clear stays local');

            const hunterRun = createRun({ id: 'test:r4-hunter', seed: 'r4-hunter', pointId: 'ruins', catalog, layout, profile, stats: deriveHome(profile), hero: deriveHero(profile, 'third') });
            assert(commandRun(hunterRun, { type: 'stationHero', anchorId: 'anchor-flank' }, catalog).ok, 'hunter station flank');
            hunterRun.phase = 'defense';
            const flank = hunterRun.heroAnchors.find(a => a.id === 'anchor-flank');
            const far = hunterRun.heroAnchors.find(a => a.id === 'anchor-near');
            const foeOf = (id, x, y, thief) => ({ id, kind: 'bone_walker', x, y, hp: 100, maxHp: 100, armor: 0, shield: 0, speed: 0, damage: 1, range: 20, attackCooldown: 60, cooldown: 60, dying: false, deathAge: 0, bornTick: 0, thief, elite: false, flying: false, slow: 0, slowUntil: 0 });
            hunterRun.enemies = [
                foeOf('e-far', far.x, far.y, true),
                foeOf('e-main', flank.x + 40, flank.y, false),
                foeOf('e-flank', flank.x + 20, flank.y, true)
            ];
            stepRun(hunterRun, 60, catalog);
            const flankFoe = hunterRun.enemies.find(e => e.id === 'e-flank');
            const mainFoe = hunterRun.enemies.find(e => e.id === 'e-main');
            const farFoe = hunterRun.enemies.find(e => e.id === 'e-far');
            assert(flankFoe.hp < 100, 'hunter passive hits the nearest target first');
            equal(mainFoe.hp, 100, 'hunter leaves the next-nearest target for later');
            equal(farFoe.hp, 100, 'hunter passive does not hit out-of-range target');
            assert(commandRun(hunterRun, { type: 'skill' }, catalog).ok, 'hunter cast skill');
        }],
        ['R8 hero second passives: smith rescue repair, hunter elite/shield mark, mage echo splash path', () => {
            const profile = createProfile(); profile.progress.runs = 3; profile.progress.tutorial = 4;
            profile.heroes.second = { level: 1, equipment: [0, 0, 0], injury: 0 };
            profile.heroes.third = { level: 1, equipment: [0, 0, 0], injury: 0 };
            const layout = { ...ruleTestLayout('ruins'), sceneId: 'scene-ruins' };
            const foe = (id, x, y, opts = {}) => ({ id, kind: 'bone_walker', x, y, hp: opts.hp || 100, maxHp: opts.hp || 100,
                armor: 0, shield: opts.shield || 0, speed: 0, damage: 1, range: 20, attackCooldown: 60, cooldown: 60,
                dying: false, deathAge: 0, bornTick: 0, thief: false, elite: Boolean(opts.elite), flying: false, slow: 0, slowUntil: 0 });

            // ② 铁匠「坚壁援护」：圈内濒危（≤30%）塔优先抢修，维修量 ×1.5
            const smithRun = createRun({ id: 'test:r8-smith', seed: 'r8-smith', pointId: 'ruins', catalog, layout, profile, stats: deriveHome(profile), hero: deriveHero(profile, 'second') });
            assert(commandRun(smithRun, { type: 'build', slotId: 's0', kind: 'arrow' }, catalog).ok, 'smith build');
            const smithTower = smithRun.towers[0];
            smithTower.x = smithRun.heroAnchors[0].x + 20; smithTower.y = smithRun.heroAnchors[0].y;
            smithTower.hp = Math.round(smithTower.maxHp * 0.2);
            const smithBefore = smithTower.hp;
            smithRun.phase = 'defense';
            stepRun(smithRun, 60, catalog);
            // 基础段 round(45×0.2)=9；救援 ×1.5≈14。濒危抢修回血应高于基础单段。
            assert(smithTower.hp > smithBefore + 10, 'rescue repair boosts endangered tower above base amount');

            // ③ 猎手「弱点标记」：精英目标优先被命中；普通目标留在射程内不被波及
            const hunterRun = createRun({ id: 'test:r8-hunter', seed: 'r8-hunter', pointId: 'ruins', catalog, layout, profile, stats: deriveHome(profile), hero: deriveHero(profile, 'third') });
            assert(commandRun(hunterRun, { type: 'stationHero', anchorId: 'anchor-flank' }, catalog).ok, 'hunter station flank');
            const flank = hunterRun.heroAnchors.find(a => a.id === 'anchor-flank');
            hunterRun.enemies = [foe('h-elite', flank.x + 30, flank.y, { elite: true }), foe('h-normal', flank.x + 70, flank.y, {})];
            hunterRun.phase = 'defense';
            stepRun(hunterRun, 60, catalog);
            const hElite = hunterRun.enemies.find(e => e.id === 'h-elite');
            const hNormal = hunterRun.enemies.find(e => e.id === 'h-normal');
            assert(hElite.hp < 100, 'marked elite is hit first');
            equal(hNormal.hp, 100, 'unmarked normal stays untouched');

            // ① 法师「法刃回响」：驻守攻击主目标；邻近第二目标在场不报错（20% 溅射概率，真机观察触发）
            const mageRun = createRun({ id: 'test:r8-mage', seed: 'r8-mage', pointId: 'ruins', catalog, layout, profile, stats: deriveHome(profile), hero: deriveHero(profile, 'mage') });
            const near = mageRun.heroAnchors[0];
            mageRun.enemies = [foe('m-main', near.x + 30, near.y, {}), foe('m-echo', near.x + 70, near.y, {})];
            mageRun.phase = 'defense';
            stepRun(mageRun, 60, catalog);
            const mMain = mageRun.enemies.find(e => e.id === 'm-main');
            assert(mMain.hp < 100, 'mage hits primary target');
        }],
        ['R4 legacy gate/bridge/barricade commands removed; build validation rejects occupied/collector/out-of-bounds spots', () => {
            const profile = createProfile(); profile.progress.runs = 3; profile.progress.tutorial = 4;
            const sceneLayout = {
                ...ruleTestLayout('forest'),
                sceneId: 'scene-forest',
                core: { x: 1550, y: 560 },
                obstacles: [{ id: 'o1', x: 520, y: 360, radius: 72 }]
            };
            const run = createRun({ id: 'test:r4-mechanic', seed: 'r4-mech', pointId: 'forest', catalog, layout: sceneLayout, profile, stats: deriveHome(profile), hero: deriveHero(profile) });
            assert(commandRun(run, { type: 'build', slotId: run.slots.find(s => !s.locked).id, kind: 'arrow' }, catalog).ok, 'build one arrow on unlocked slot');

            // 落点校验：开放战场空地可建；岩体/采集器/画布外拒绝
            assert(commandRun(run, { type: 'build', x: 400, y: 300, kind: 'arrow' }, catalog).ok, 'build on open field point');
            equal(commandRun(run, { type: 'build', x: 520, y: 360, kind: 'arrow' }, catalog).error, 'BLOCKED_BY_OBSTACLE', 'reject build on static obstacle');
            equal(commandRun(run, { type: 'build', x: 600, y: 540, kind: 'arrow' }, catalog).error, 'BLOCKED_BY_COLLECTOR', 'reject build on collector');
            equal(commandRun(run, { type: 'build', x: 10, y: 360, kind: 'arrow' }, catalog).error, 'OUT_OF_BUILD_ZONE', 'reject build outside bounds');

            // 闸门/桥梁/路障机关命令与实体字段已移除；承压续进由 battle-route-tests 通用阻挡用例覆盖
            assert(!('gate' in run) && !('bridge' in run) && !('barricades' in run), 'legacy mechanic fields removed');
            equal(commandRun(run, { type: 'toggleGate' }, catalog).error, 'UNKNOWN_COMMAND', 'gate command removed');
            equal(commandRun(run, { type: 'repairBridge' }, catalog).error, 'UNKNOWN_COMMAND', 'bridge command removed');
            equal(commandRun(run, { type: 'buildBarricade' }, catalog).error, 'UNKNOWN_COMMAND', 'barricade command removed');
        }],
        ['first tutorial cannot bypass build, harvest or extraction', () => {
            const run = fixture(catalog, 'tutorial', 'ruins', 0);
            // 新口径：首局预置两座推荐箭塔，备战可直接开始；卖光防线后建塔门控仍然拦截。
            assert(run.towers.length >= 1, 'starter towers prebuilt');
            for (const tower of [...run.towers]) commandRun(run, { type: 'sell', slotId: tower.slotId }, catalog);
            equal(commandRun(run, { type: 'start' }, catalog).error, 'TUTORIAL_BUILD_REQUIRED', 'build gate');
            fourArrows(run, catalog); commandRun(run, { type: 'start' }, catalog);
            equal(commandRun(run, { type: 'close' }, catalog).error, 'TUTORIAL_HARVEST_REQUIRED', 'harvest gate');
            for (const site of run.collectors) site.progress = .34;
            run.enemies = []; run.wave.queue = [];
            commandRun(run, { type: 'close' }, catalog);
            equal(commandRun(run, { type: 'continue' }, catalog).error, 'TUTORIAL_EXTRACT_REQUIRED', 'extract gate');
        }],
        ['tutorial step follows start → harvest → extract on first run', () => {
            const run = fixture(catalog, 'tut-step', 'ruins', 0);
            let step = tutorialStep(run);
            assert(step && step.step === 'start' && step.index === 1, 'step 1 start');
            commandRun(run, { type: 'start' }, catalog);
            step = tutorialStep(run);
            assert(step && step.step === 'harvest' && step.index === 2, 'step 2 harvest');
            const active = run.collectors.find(site => !site.closed && site.hp > 0);
            active.progress = .5;
            step = tutorialStep(run);
            assert(step && step.step === 'harvest' && step.title.includes('清完'), 'harvest clear-enough variant');
            run.enemies = []; run.wave.queue = [];
            commandRun(run, { type: 'close' }, catalog);
            step = tutorialStep(run);
            assert(step && step.step === 'extract' && step.index === 3, 'step 3 extract');
        }],
        ['tutorial step is null after the first run', () => {
            const run = fixture(catalog, 'tut-step-2', 'ruins', 1);
            assert(tutorialStep(run) === null, 'no tutorial after first run');
        }],
        ['manual close preserves residual enemies and queue', () => {
            const run = fixture(catalog); fourArrows(run, catalog); commandRun(run, { type: 'start' }, catalog); stepRun(run, 1, catalog);
            const ids = run.enemies.map(e => e.id); const count = run.wave.queue.length; const hp = run.core.hp;
            assert(commandRun(run, { type: 'close' }, catalog).ok, 'close');
            equal(run.enemies.map(e => e.id), ids, 'retained enemies'); equal(run.wave.queue.length, count, 'retained queue'); equal(run.core.hp, hp, 'no core heal');
        }],
        ['auto token exactly once and legal freeze', () => {
            const run = fixture(catalog, 'auto'); fourArrows(run, catalog); run.phase = 'choice';
            run.towers.forEach(t => { t.damage *= 10; });
            assert(beginAutoWave(run, 'node:1', 1, catalog).ok, 'auto start'); const wave = run.waveIndex;
            equal(beginAutoWave(run, 'node:1', 1, catalog).error, 'TOKEN_ALREADY_USED', 'token once'); equal(run.waveIndex, wave, 'single wave');
            assert(!commandRun(run, { type: 'build', slotId: 's5', kind: 'arrow' }, catalog).ok, 'frozen layout');
            stepRun(run, 18000, catalog); equal(run.phase, 'autoWaveDone', 'auto completed one wave');
            assert(restoreDefense(run).ok && run.heroPresent, 'return hero');
        }],
        ['settlement protection material-only capped and terminal quote identity', () => {
            const run = fixture(catalog, 'fail', 'ruins', 3, { protection: .2 }); run.modifiers.protection = .3;
            run.cargo = { materials: { metal: 101, wood: 20 }, treasures: [{ id: 't', value: 90 }], blueprints: ['书库遗志'], shards: 2, tokens: [{ relicId: 'ember_crown' }] };
            const profile = clone(run.profileSnapshot); const q = quoteSettlement(run, run.profileSnapshot, 'failure');
            equal(q.materials.metal, 35, 'floor 35%'); equal([q.treasures.length, q.blueprints.length, q.shards, q.tokens.length], [0, 0, 0, 0], 'physical only');
            assert(q === quoteSettlement(run, {}, 'extract'), 'cached identity'); equal(run.profileSnapshot, profile, 'profile untouched');
        }],
        ['cargo prioritizes carried modules and optimizes value with explicit leftovers', () => {
            const run = fixture(catalog); run.modules = [{ id: 'm', kind: 'frost_ring', state: 'carried', cost: { metal: 120, crystal: 60 } }];
            run.cargo.materials = { metal: 200, crystal: 80 }; run.cargo.treasures = [{ id: 'valuable', kind: 'gem', slots: 2, value: 500 }];
            const pack = packCargo(run); assert(pack.used <= pack.capacity, 'within cap'); assert(pack.modules.length === 1, 'module first');
            assert(pack.treasures.some(t => t.id === 'valuable'), 'backpack optimization'); assert(pack.leftovers.materials.metal > 0, 'explicit overflow');
        }],
        ['salvage and prior refund never exceed original cost', () => {
            const run = fixture(catalog, 'salvage', 'ruins', 3, { salvage: 1 });
            run.costLedger = [{ id: 't', cost: { metal: 20 }, refunded: { metal: 13 }, deployed: true }];
            const q = quoteSettlement(run, run.profileSnapshot); assert(q.salvage.metal <= 7, 'bounded salvage');
        }],
        ['iron armor, wind hp, harvest and all relic effect paths derive', () => {
            const run = fixture(catalog); run.affixes = ['iron_wall', 'gale']; deriveModifiers(run, catalog);
            equal(run.modifiers.enemyArmor, 1.3, 'iron'); equal(run.modifiers.enemyHp, .85, 'gale');
            for (const relic of catalog.relics) {
                const sample = fixture(catalog); sample.relics = [relic.id]; deriveModifiers(sample, catalog);
                assert(relic.effects.some(e => e.stat === 'collectorCount' || sample.modifiers[e.stat] !== runWithoutRelics(catalog)[e.stat]), `nonempty relic ${relic.id}`);
            }
        }],
        ['affix cap and exclusive groups', () => {
            const run = fixture(catalog); run.depth = 4; run.affixes = ['gale', 'corrosion', 'greed'];
            const before = clone(run.rogueCounters); assert(drawAffix(run, catalog).ok, 'cap no-op');
            equal(run.affixes.length, 3, 'max three'); equal(run.rogueCounters, before, 'cap consumes no random');
        }],
        ['30/60/120Hz render schedules replay identically', () => {
            const runs = [30, 60, 120].map(hz => playFirst(fixture(catalog, 'replay'), catalog, hz));
            equal(snapshot(runs[0]), snapshot(runs[1]), '30 vs 60'); equal(snapshot(runs[1]), snapshot(runs[2]), '60 vs 120');
        }],
        ['point environmental traits are real config contracts', () => {
            assert(catalog.points.find(p => p.id === 'forest').environment.poisonDps > 0, 'poison');
            assert(catalog.balance.enemies.find(e => e.kind === 'blight_moth').flying, 'flying');
            assert(catalog.balance.enemies.find(e => e.kind === 'shield_guard').shield > 0, 'shield');
            assert(catalog.balance.enemies.find(e => e.kind === 'bomb_spore').explosion.damage > 0, 'blast');
            const b = catalog.balance;
            for (const key of ['baseBudget', 'tutorialBudget', 'waveInterval', 'wavesPerBatch', 'spawnInterval', 'harvestSeconds', 'coreHp']) {
                assert(Number.isFinite(b[key]) && b[key] > 0, `balance.${key} positive`);
            }
            assert(b.wavesPerBatch >= 2 && b.wavesPerBatch <= 3, 'prototype batch wave band');
            assert(b.harvestSeconds >= 18 && b.harvestSeconds <= 30, 'prototype harvest band');
        }]
    ];
}
function runWithoutRelics(catalog) { const run = fixture(catalog); return deriveModifiers(run, catalog); }
/** Browser pure-call entry. No builds, shell, Node libraries or implicit 2000-run loop. */
export async function runRuleTests(options = {}) {
    const catalog = options.catalog || (options.towers ? options : await loadCatalog());
    const results = [];
    for (const [name, execute] of testCases(catalog)) {
        try { execute(); results.push({ name, ok: true }); }
        catch (error) { results.push({ name, ok: false, error: error.message }); }
    }
    const harvest = runHarvestTests();
    results.push(...harvest.results.map(test => ({ ...test, name: `harvest: ${test.name}` })));
    const routes = runBattleRouteTests();
    results.push(...routes.results.map(test => ({ ...test, name: `battle routes: ${test.name}` })));
    const failed = results.filter(test => !test.ok);
    return { ok: !failed.length, total: results.length, passed: results.length - failed.length, failed: failed.length, results };
}
/** Real-step deterministic policy, never a target-rate coin toss. */
function regressionRun(catalog, index) {
    const profile = createProfile();
    const tier = index % 3;
    profile.progress.runs = tier === 0 ? 0 : 3;
    profile.progress.tutorial = tier === 0 ? 0 : 4;
    // Proxy represents a progressed player: mid ring/stack tech and base auto policies.
    profile.tech.ringCapacity = 2; profile.tech.stack = 1;
    profile.tech.autoRepair = 1; profile.tech.autoUpgrade = 1;
    profile.tech.autoSkill = 1; profile.tech.autoHarvest = 1;
    const run = createRun({ id: `regression:${index}`, seed: `regression-v1-${index}`, pointId: 'ruins',
        profile, stats: deriveHome(profile), hero: deriveHero(profile), layout: ruleTestLayout(), catalog });
    openingDefense(run, catalog); commandRun(run, { type: 'start' }, catalog);
    // Proxy automaton: upgrade existing towers, add a repair tower, and fire hero skill on clusters.
    const spendUpgrades = () => {
        for (const tower of run.towers.filter(t => t.hp > 0 && t.level < 3).sort((a, b) => a.level - b.level || a.id.localeCompare(b.id))) {
            commandRun(run, { type: 'upgrade', slotId: tower.slotId }, catalog);
        }
        if (!run.towers.some(t => t.kind === 'repair')) {
            const free = run.slots.find(s => !s.locked && s.enabled !== false && !run.towers.some(t => t.slotId === s.id));
            if (free) commandRun(run, { type: 'build', slotId: free.id, kind: 'repair' }, catalog);
        }
    };
    let decisions = 0; let continues = 0; let guard = 0; const probe = [];
    while (!run.terminalLocked && guard < 36000) {
        if (run.phase === 'defense') {
            spendUpgrades();
            const alive = run.enemies.filter(e => e.hp > 0 && !e.dying).length;
            if (run.skillCooldown <= 0 && alive >= 4) useHeroSkill(run, catalog);
            const st = estimateStability(run, catalog); const plan = run.wave?.plan;
            probe.push({ depth: run.depth, wave: run.waveIndex, alive, budget: plan?.budget, hp: Math.round(plan?.hp || 0),
                dps: Math.round(st.dps), score: +st.score.toFixed(2), core: Math.round(run.core.hp),
                towers: run.towers.filter(t => t.hp > 0).map(t => `${t.kind[0]}${t.level}`).join(','), temp: { ...run.temporary } });
            const stepped = stepRun(run, 120, catalog); guard += stepped.ticks;
        }
        else if (run.phase === 'choice') {
            const pack = packCargo(run); const stability = estimateStability(run, catalog);
            const worthContinuing = !run.firstWindowOnlyExtract && run.depth < 5 && stability.score >= .95 && pack.used < pack.capacity && run.core.hp / run.core.maxHp > .45;
            if (!run.firstWindowOnlyExtract) decisions += 1;
            if (!worthContinuing) quoteSettlement(run, run.profileSnapshot, 'extract');
            else { continues += 1; commandRun(run, { type: 'continue' }, catalog); }
        } else if (run.phase === 'relicChoice') {
            const chosen = run.offers.map(id => catalog.relics.find(r => r.id === id)).sort((a, b) => Number(b.series === 'offense') - Number(a.series === 'offense') || a.id.localeCompare(b.id, 'en'))[0];
            if (!chosen || !commandRun(run, { type: 'relic', id: chosen.id, smelt: run.relics.length >= 6 }, catalog).ok) break;
        } else if (run.phase === 'incident') {
            const definition = catalog.incidents.find(item => item.id === run.incident.id);
            let accepted = false;
            for (const option of definition.options.map((option, index) => ({ option, index })).sort((a, b) => Number(b.option.skip) - Number(a.option.skip))) {
                if (commandRun(run, { type: 'incident', index: option.index }, catalog).ok) { accepted = true; break; }
            }
            if (!accepted) break;
        } else break;
    }
    if (!run.terminalLocked) quoteSettlement(run, run.profileSnapshot, 'abort');
    return { index, seed: run.seed, reason: run.result.reason, depth: run.depth, ticks: run.tick, decisions, continues, peakEnemies: run.peakEnemies || 0, quote: run.result.id, timedOut: guard >= 36000, probe };
}
/** Incremental runner: callers choose when to schedule each batch on their only loop. */
export function createRegressionRunner(catalog, count = 2000, startIndex = 0) {
    if (!Number.isSafeInteger(count) || count < 0) throw new Error('INVALID_SIMULATION_COUNT');
    const samples = []; let cursor = 0;
    const summarize = () => {
        const decisions = samples.reduce((sum, sample) => sum + sample.decisions, 0);
        return { count: samples.length, requested: count, done: cursor >= count, policy: 'capacity-stability-v2', ruleVersion: catalog.balance.version,
            decisions, continues: samples.reduce((sum, sample) => sum + sample.continues, 0),
            continueRate: decisions ? samples.reduce((sum, sample) => sum + sample.continues, 0) / decisions : null,
            averageSeconds: samples.length ? samples.reduce((sum, sample) => sum + sample.ticks / 60, 0) / samples.length : 0,
            failures: samples.filter(s => s.reason === 'failure').length, timeouts: samples.filter(s => s.timedOut).length,
            samples, note: 'Observed policy outcomes, not proof of solvability or human choice targets.' };
    };
    return { get done() { return cursor >= count; }, step(batch = 1) {
        const end = Math.min(count, cursor + Math.max(1, Math.floor(batch)));
        for (; cursor < end; cursor += 1) samples.push(regressionRun(catalog, cursor + startIndex));
        return summarize();
    }, result: summarize };
}
/** Async browser helper yields after every actual simulated run, not a blocking 2000-run frame. */
export async function simulateRegression(count = 2000, options = {}) {
    const catalog = options.catalog || await loadCatalog();
    const runner = createRegressionRunner(catalog, count, options.startIndex || 0);
    while (!runner.done) {
        const progress = runner.step(1); if (options.onProgress) options.onProgress(progress);
        await new Promise(resolve => setTimeout(resolve, 0));
    }
    return runner.result();
}
