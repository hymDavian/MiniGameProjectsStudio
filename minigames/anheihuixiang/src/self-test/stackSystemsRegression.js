/**
 * Synchronous, browser-only domain regression. Importing this file runs nothing.
 * Every WorldSystem owns a private store/event bus/state machine/profile. Never
 * call init/teardown (payment/ad singletons), bind the live game, or touch saves.
 * Gameplay RNG/map generation is seeded; opaque factory/World IDs may vary.
 */
import { EventBus } from '../core/eventBus.js';
import { Store } from '../core/store.js';
import { StateMachine } from '../core/stateMachine.js';
import { WorldSystem, createInitialWorld } from '../game/world.js';
import { TutorialGuide } from '../game/tutorial.js';
import { createProfile, sanitizeProfile, deriveStats, addToInventory, addToStash } from '../game/player.js';
import { createEquipment, makeGem, makeRune, materialKey, createStackInventory } from '../game/itemFactory.js';
import { availableCount, reservedCount, stackCount } from '../game/stackInventory.js';
import { getClass } from '../game/data/classes.js';
import { BASE_BY_KEY, GEM_BY_KEY, RUNES } from '../game/data/items.js';
import { createRng } from '../game/rng.js';
import { generateDungeon, markVisibility } from '../game/dungeon.js';
import { loadingPort, loadingSnapshot } from '../game/loading.js';

const SEED = 0x51ac7e57;
const REWARDS = ['sample', 'base', 'rune1', 'rune2', 'gem1', 'gem2', 'gem3'];
const MATERIAL_REWARDS = REWARDS.slice(2);
const copy = (value) => JSON.parse(JSON.stringify(value));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const near = (a, b) => Math.abs(a - b) < 0.000001;

export function runStackSystemsRegression() {
    const result = {
        assertions: 0, failures: 0, failedCases: '', cases: 0,
        inventoryCases: 0, cubeCases: 0, tutorialCases: 0, potionCases: 0,
        gemUpgrades: 0, runeUpgrades: 0, craftCalls: 0,
        memorySaves: 0, toastCount: 0, loadingStateCases: 0,
        // The singleton startup-loading overlay requires a separate UI test.
        loadingUiDeferred: 1,
    };
    const failures = [];
    const fixtures = [];
    const initialLoadingPort = loadingPort();
    let caseName = '';
    function check(condition, label, detail = '') {
        result.assertions++;
        if (!condition) {
            result.failures++;
            failures.push(`${caseName}: ${label}${detail ? ` (${detail})` : ''}`);
        }
        return !!condition;
    }
    function test(group, name, body) {
        caseName = name;
        result.cases++;
        result[`${group}Cases`]++;
        try { body(); }
        catch (error) {
            check(false, 'exception', String(error?.message || error));
        }
    }
    function equipment(f, baseKey = 'ring0', rarity = 'normal', ilvl = 24, holes = 0) {
        const item = createEquipment(f.system.rng, ilvl, rarity, baseKey);
        // Legal, explicit preconditions; the test never substitutes a business method.
        item.maxSockets = holes;
        item.sockets = new Array(holes).fill(null);
        return item;
    }
    function fixture({ classId = 'sorceress', tutorial = false, run = false,
        profile: suppliedProfile = null, state = 'playing' } = {}) {
        const profile = suppliedProfile || createProfile(classId);
        const data = createInitialWorld();
        const system = new WorldSystem();
        system.rng = createRng(SEED);
        const events = new EventBus();
        system.world = data;
        system.store = new Store(data);
        system.events = events;
        system.state = new StateMachine(state);
        system.tutorial = new TutorialGuide(system);
        data.profile = profile;
        data.screen = 'playing';
        const f = { system, data, profile, run: null, toasts: [], skills: [], saved: null };
        fixtures.push(f);
        events.on('ui:toast', (payload) => f.toasts.push(payload));
        events.on('game.skill', (payload) => f.skills.push(payload));
        // Deep memory snapshots preserve save/receipt atomicity without localStorage.
        system.persistNow = () => {
            f.saved = copy(data.profile);
            system.savedProfiles[system.activeSlot] = f.saved;
            system.savedProfile = f.saved;
            system.saveDirty = false;
            result.memorySaves++;
        };
        system.flushSave = (force = false) => {
            if (data.profile && (force || system.saveDirty)) system.persistNow();
        };
        if (!suppliedProfile) {
            profile.createdAt = SEED;
            if (!tutorial) Object.assign(profile.tutorial, { active: false, step: 'skipped' });
            // Replace Date.now-seeded starter rolls with reproducible real equipment.
            const weapon = ['sorceress', 'druid'].includes(classId) ? 'staff0'
                : classId === 'berserker' ? 'axe0' : 'sword0';
            profile.equipment.weapon = equipment(f, weapon, 'normal', 1);
            profile.equipment.armor = equipment(f, 'armor0', 'normal', 1);
            if (classId === 'paladin') profile.equipment.shield = equipment(f, 'shield0', 'normal', 1);
        }
        if (run) {
            // Explicit isolated run fixture, matching startRun's public data shape.
            // Unlike startRun, it needs no global makeSeed/Math.random override.
            const rng = createRng(SEED);
            const map = generateDungeon(rng, 1);
            const stats = deriveStats(profile);
            const player = {
                x: map.start.x, y: map.start.y, radius: 13,
                hp: stats.maxLife, mana: stats.maxMana, facing: { x: 1, y: 0 },
                attackCd: 0, skillCd: {}, buffs: [], potionCd: 0,
                whirlwind: null, invuln: 0, hurt: 0, level: profile.level,
            };
            f.run = {
                depth: 1, seed: SEED, rng, map, player, stats,
                startPlayerX: player.x, startPlayerY: player.y,
                monsters: [], allies: [], projectiles: [], groundItems: [],
                effects: [], floating: [], telegraphs: [],
                camera: { x: player.x, y: player.y }, exitActive: false,
                boss: null, bossKilled: false, kills: 0, goldEarned: 0,
                itemsFound: 0, damageDealt: 0, damageTaken: 0, elapsed: 0,
                startTime: SEED, lastDamageSource: '',
            };
            data.run = f.run;
            markVisibility(map, player.x, player.y, stats.revealRadius);
            system.tutorial.onRun(f.run);
        }
        return f;
    }
    function grant(f, item, stash = false) {
        const added = stash ? addToStash(f.profile, item) : addToInventory(f.profile, item);
        check(added.ok, `fixture grant ${materialKey(item) || item.baseKey}`);
        return item;
    }
    function material(f, key, count) { f.profile.stackInventory[key] = count; }
    function reserve(f, key, count = 3) {
        for (let i = 0; i < count; i++) f.system.cubeAddMaterial(key);
    }
    function craft(f) { result.craftCalls++; f.system.cubeCraft(); }
    function unchangedStacks(before, profile, deltas = {}) {
        return Object.keys(before).every((key) => stackCount(profile, key) === before[key] + (deltas[key] || 0));
    }
    function totalStacks(profile) {
        return Object.values(profile.stackInventory).reduce((sum, count) => sum + count, 0);
    }
    function resources(f) {
        const p = f.run.player;
        return copy({ hp: p.hp, mana: p.mana, potions: f.profile.potions,
            potionCd: p.potionCd, skillCd: p.skillCd,
            projectiles: f.run.projectiles.length, skills: f.skills.length });
    }
    function combatReady(f) {
        check(f.system.canCombatAct(f.run), 'real combat gate ready',
            `loading=${loadingSnapshot().blocking}, state=${f.system.state.state}, hidden=${typeof document !== 'undefined' && document.hidden}`);
    }
    function earnRewards(f) {
        const guide = f.system.tutorial;
        const first = guide.makeRewards();
        check(first.length === 7 && new Set(first.map((item) => item.id)).size === 7, 'makeRewards returns seven distinct identities');
        check(same(first.map((item) => item.id), guide.makeRewards().map((item) => item.id)), 'makeRewards reuses reward identities');
        check(!guide.data.earned && totalStacks(f.profile) === 0, 'makeRewards alone grants nothing');
        guide.step('attack');
        const monster = f.run.monsters.find((entry) => entry.tutorialGuide && !entry.dead);
        check(!!monster, 'real tutorial guide spawned');
        f.system.killMonster(f.run, monster);
        check(guide.data.earned && guide.data.step === 'pickup', 'real reward drop sets earned/pickup');
        check(f.run.groundItems.length === 7, 'real reward drop creates seven ground items');
        check(f.saved?.tutorial?.earned === true, 'earned checkpoint saved to memory');
        const before = f.run.groundItems.map((ground) => ground.item.id);
        guide.dropRewards(f.run, monster);
        check(same(before, f.run.groundItems.map((ground) => ground.item.id)), 'repeated reward settlement grants nothing');
    }
    function pickupReward(f, key) {
        const id = f.profile.tutorial.ids[key];
        const ground = f.run.groundItems.find((entry) => entry.item.id === id);
        check(!!ground, `ground reward ${key} exists`);
        if (ground) {
            // 掉落有真实散射，领取用例先准备“已走近”前态，不越过真实拾取距离检查。
            f.run.player.x = ground.x;
            f.run.player.y = ground.y;
            f.system.pickup(ground.id);
        }
        check(f.profile.tutorial.received[key] === true, `pickup records ${key} receipt`);
        check(!f.run.groundItems.some((entry) => entry.item.id === id), `pickup removes ${key} ground item`);
        check(f.saved?.tutorial?.received?.[key] === true, `pickup checkpoints ${key} receipt`);
    }

    test('inventory', 'new inventories and character isolation', () => {
        const characters = ['sorceress', 'paladin', 'berserker', 'druid'].map((classId) => createProfile(classId));
        for (const profile of characters) {
            const keys = Object.keys(profile.stackInventory);
            check(profile.version === 4 && keys.length === 63, `${profile.classId}: 63 v4 material entries`);
            check(keys.filter((key) => key.startsWith('rune:')).length === 33, `${profile.classId}: 33 runes`);
            check(keys.filter((key) => key.startsWith('gem:')).length === 30, `${profile.classId}: 30 gems`);
            check(Object.values(profile.stackInventory).every((count) => count === 0), `${profile.classId}: zero starting materials`);
        }
        addToInventory(characters[0], Object.assign(makeRune('Tir'), { stack: 137 }));
        check(characters[0].stackInventory['rune:Tir'] === 137, 'stacks above 99 are accepted');
        check(characters.slice(1).every((p) => p.stackInventory['rune:Tir'] === 0), 'other character inventories remain untouched');
        const loaded = characters.map((p) => sanitizeProfile(copy(p)));
        loaded[0].stackInventory['rune:Tir']++;
        check(loaded.slice(1).every((p) => p.stackInventory['rune:Tir'] === 0)
            && characters[0].stackInventory['rune:Tir'] === 137, 'sanitized characters and source have independent maps');
    });

    test('inventory', 'full bag and stash still permit real material pickup', () => {
        const f = fixture({ run: true });
        for (let i = 0; i < 50; i++) grant(f, equipment(f));
        for (let i = 0; i < 60; i++) grant(f, equipment(f), true);
        const bag = copy(f.profile.inventory);
        const stash = copy(f.profile.stash);
        for (const item of [makeRune('Tir'), makeGem('ruby', 0)]) {
            const key = materialKey(item);
            material(f, key, 99);
            f.system.dropGroundItem(f.run, item, f.run.player.x, f.run.player.y);
            f.system.pickup(item.id);
            check(stackCount(f.profile, key) === 100, `${key}: pickup increments 99 to 100`);
            check(!f.run.groundItems.some((ground) => ground.item.id === item.id), `${key}: pickup succeeds on real ground item`);
        }
        check(same(bag, f.profile.inventory) && same(stash, f.profile.stash), '50 bag / 60 stash equipment unchanged');
        check(f.profile.itemsFound === 2 && f.run.itemsFound === 2, 'both real pickup counters increment');
    });

    test('inventory', 'v3 migration conserves all loose material units and occupied sockets', () => {
        const f = fixture();
        const p = f.profile;
        p.level = 26;
        p.gold = 12345;
        p.xp = 71;
        p.maxDepth = 12;
        p.selectedDepth = 7;
        p.skills.fireball = 5;
        p.skills.frost_nova = 2;
        p.skills.chain_lightning = 3;
        p.skills.teleport = 1;
        p.equipment.weapon = equipment(f, 'staff0', 'normal', 24, 2);
        grant(f, makeRune('Tir'));
        grant(f, makeGem('ruby', 0));
        f.system.socketGem(p.equipment.weapon.id, 'stack:rune:Tir');
        f.system.socketGem(p.equipment.weapon.id, 'stack:gem:ruby:0');
        check(p.equipment.weapon.sockets.every(Boolean), 'migration fixture has two real occupied sockets');
        for (let i = 0; i < 50; i++) p.inventory.push(equipment(f));
        for (let i = 0; i < 60; i++) p.stash.push(equipment(f));
        p.inventory.unshift(Object.assign(makeRune('Tir'), { stack: 3 }));
        p.inventory.splice(25, 0, Object.assign(makeGem('ruby', 0), { stack: 137 }));
        p.inventory.push(Object.assign(makeRune('El'), { stack: 101 }));
        p.stash.unshift(Object.assign(makeRune('Tir'), { stack: 99 }));
        p.stash.splice(31, 0, Object.assign(makeGem('ruby', 0), { stack: 7 }));
        p.stash.push(Object.assign(makeGem('diamond', 4), { stack: 205 }));
        const raw = copy(p);
        raw.version = 3;
        delete raw.stackInventory;
        const before = copy(raw);
        const expected = createStackInventory();
        for (const item of [...raw.inventory, ...raw.stash]) {
            const key = materialKey(item);
            if (key) expected[key] += item.stack || 1;
        }
        const migrated = sanitizeProfile(raw);
        check(migrated?.version === 4, 'v3 becomes v4');
        check(same(migrated.stackInventory, expected), 'bag + stash totals conserved, including >99 before slot truncation');
        check(migrated.inventory.length === 50 && migrated.stash.length === 60, 'all legal equipment slots retained');
        check(same(migrated.inventory.map((i) => i.id), raw.inventory.filter((i) => !materialKey(i)).map((i) => i.id))
            && same(migrated.stash.map((i) => i.id), raw.stash.filter((i) => !materialKey(i)).map((i) => i.id)), 'equipment identity/order preserved');
        check(![...migrated.inventory, ...migrated.stash].some(materialKey), 'no loose material instances remain');
        check(same(migrated.equipment, raw.equipment), 'equipment and socket contents are not dismantled or changed');
        for (const field of ['gold', 'level', 'xp', 'skills', 'maxDepth', 'selectedDepth', 'potions', 'classId']) {
            check(same(migrated[field], raw[field]), `${field} survives migration`);
        }
        const again = sanitizeProfile(copy(migrated));
        check(same(again, migrated), 'repeat sanitize is idempotent');
        check(same(raw, before), 'sanitize does not mutate the v3 input');
        const withExisting = copy(raw);
        withExisting.stackInventory = { 'rune:Tir': 11, 'gem:ruby:0': 13 };
        const combined = sanitizeProfile(withExisting);
        const combinedExpected = { ...expected, 'rune:Tir': expected['rune:Tir'] + 11,
            'gem:ruby:0': expected['gem:ruby:0'] + 13 };
        check(same(combined.stackInventory, combinedExpected), 'existing v4 quantities and legacy loose units merge once');
        check(same(sanitizeProfile(copy(combined)), combined), 'mixed-format migration also idempotent');
    });

    test('inventory', 'received receipt does not suppress legacy bag stack migration', () => {
        const f = fixture({ tutorial: true });
        const rewards = f.system.tutorial.makeRewards();
        const raw = copy(f.profile);
        raw.version = 3;
        delete raw.stackInventory;
        raw.tutorial.earned = true;
        raw.tutorial.step = 'pickup';
        raw.tutorial.received.gem1 = true;
        raw.inventory.push(Object.assign(copy(rewards[4]), { stack: 5 }));
        const before = copy(raw);
        const migrated = sanitizeProfile(raw);
        check(migrated.tutorial.received.gem1 === true, 'existing received receipt survives');
        check(stackCount(migrated, 'gem:ruby:0') === 5 && totalStacks(migrated) === 5, 'received=true legacy bag stack5 migrates all five real units');
        check(![...migrated.inventory, ...migrated.stash].some(materialKey), 'migrated legacy material instance is removed');
        check(same(sanitizeProfile(copy(migrated)), migrated), 'received=true stack migration is idempotent');
        check(same(raw, before), 'received=true legacy source is not mutated');
        const restored = fixture({ profile: sanitizeProfile(copy(migrated)), run: true });
        const counts = copy(restored.profile.stackInventory);
        restored.system.tutorial.onRun(restored.run);
        check(same(counts, restored.profile.stackInventory) && stackCount(restored.profile, 'gem:ruby:0') === 5, 'onRun neither loses nor regrants the five migrated units');
        check(!restored.run.groundItems.some((ground) => ground.item.id === restored.profile.tutorial.ids.gem1), 'received teaching gem never redrops after migration');
    });

    test('inventory', 'overcapacity legacy equipment preserves tutorial identities and receipts', () => {
        const f = fixture({ tutorial: true });
        const rewards = f.system.tutorial.makeRewards();
        const raw = copy(f.profile);
        raw.version = 3;
        delete raw.stackInventory;
        raw.tutorial.earned = true;
        raw.tutorial.step = 'pickup';
        for (let i = 0; i < 50; i++) raw.inventory.push(equipment(f));
        // Both teaching equipment entries are beyond the bag's legal 50 slots.
        raw.inventory.push(copy(rewards[0]), copy(rewards[1]));
        // Also exceed the old sanitizer's 90-slot stash truncation boundary.
        for (let i = 0; i < 95; i++) raw.stash.push(equipment(f));
        const expectedIds = [...raw.inventory, ...raw.stash].map((item) => item.id).sort();
        const before = copy(raw);
        const migrated = sanitizeProfile(raw);
        const actualIds = [...migrated.inventory, ...migrated.stash].map((item) => item.id).sort();
        check(migrated.inventory.length === 50 && migrated.stash.length === 97, 'bag overflow moves to stash without truncating existing overcapacity stash');
        check(same(actualIds, expectedIds) && new Set(actualIds).size === expectedIds.length, 'all 147 equipment identities survive exactly once');
        for (const key of ['sample', 'base']) {
            check(migrated.stash.some((item) => item.id === migrated.tutorial.ids[key]), `overflow teaching ${key} is preserved in stash`);
            check(migrated.tutorial.received[key] === true, `preserved overflow ${key} records receipt`);
        }
        check(same(sanitizeProfile(copy(migrated)), migrated), 'overcapacity migration is idempotent');
        check(same(raw, before), 'overcapacity legacy source is not mutated');
        const restored = fixture({ profile: sanitizeProfile(copy(migrated)), run: true });
        restored.system.tutorial.onRun(restored.run);
        check(restored.run.groundItems.length === 5 && restored.run.groundItems.every((ground) => !!materialKey(ground.item)), 'onRun restores only five unclaimed materials, not preserved teaching equipment');
        for (const key of ['sample', 'base']) {
            const id = restored.profile.tutorial.ids[key];
            check([...restored.profile.inventory, ...restored.profile.stash].filter((item) => item.id === id).length === 1
                && !restored.run.groundItems.some((ground) => ground.item.id === id), `onRun cannot duplicate preserved teaching ${key}`);
        }
    });

    test('cube', 'reservations are distinct, bounded, and never spend/refund materials', () => {
        const f = fixture();
        const key = 'gem:ruby:0';
        material(f, key, 3);
        reserve(f, key);
        check(f.data.ui.cube.length === 3 && new Set(f.data.ui.cube.map((entry) => entry.id)).size === 3, 'same material reserves three distinct units');
        check(stackCount(f.profile, key) === 3 && reservedCount(f.data.ui.cube, key) === 3
            && availableCount(f.profile, key, f.data.ui.cube) === 0, 'reservation does not debit inventory');
        const before = copy(f.data.ui.cube);
        f.system.cubeAddMaterial(key);
        check(same(before, f.data.ui.cube), 'cannot reserve more units than owned');
        const base = grant(f, equipment(f, 'staff0', 'normal', 1, 1));
        f.system.socketGem(base.id, `stack:${key}`);
        check(!base.sockets[0] && stackCount(f.profile, key) === 3, 'cannot socket the last reserved unit');
        check(f.toasts.some((toast) => toast.text.includes('预留')), 'reservation rejection explains why');
        f.system.cubeRemove(before[0].id);
        check(stackCount(f.profile, key) === 3 && f.data.ui.cube.length === 2
            && availableCount(f.profile, key, f.data.ui.cube) === 1, 'remove only releases reservation; no refund');
        f.system.cubeClear();
        f.system.cubeClear();
        check(stackCount(f.profile, key) === 3 && !f.data.ui.cube.length, 'repeated clear never adds inventory');
        material(f, key, 10);
        reserve(f, key, 8);
        check(f.data.ui.cube.length === 7 && stackCount(f.profile, key) === 10, 'seven-unit limit blocks eighth without debit');
        check(f.toasts.some((toast) => toast.text.includes('最多放入 7')), 'seven-slot limit has real toast reason');
    });

    test('cube', 'invalid recipes are atomic and material upgrades need no equipment space', () => {
        const f = fixture();
        for (let i = 0; i < 50; i++) grant(f, equipment(f));
        for (let i = 0; i < 60; i++) grant(f, equipment(f), true);
        material(f, 'gem:ruby:0', 5);
        material(f, 'gem:diamond:0', 1);
        reserve(f, 'gem:ruby:0', 2);
        reserve(f, 'gem:diamond:0', 1);
        const before = copy(f.profile);
        const reserved = copy(f.data.ui.cube);
        craft(f);
        check(same(before, f.profile) && same(reserved, f.data.ui.cube), 'invalid mixed recipe consumes nothing and keeps reservations');
        check(f.toasts.some((toast) => toast.text.includes('不构成有效配方')), 'invalid recipe returns original reason');
        f.system.cubeClear();
        reserve(f, 'gem:ruby:0');
        const stacks = copy(f.profile.stackInventory);
        craft(f);
        check(unchangedStacks(stacks, f.profile, { 'gem:ruby:0': -3, 'gem:ruby:1': 1 }), 'successful upgrade consumes exactly three, adds exactly one');
        check(f.profile.inventory.length === 50 && f.profile.stash.length === 60, 'full equipment lists do not block material result');
        check(!f.data.ui.cube.length && f.data.ui.cubeRecipe === null, 'successful craft clears reservations and recipe');
        const after = copy(f.profile);
        craft(f);
        check(same(after, f.profile), 'repeating craft cannot consume or mint again');
    });

    for (const gemKey of Object.keys(GEM_BY_KEY)) {
        for (let tier = 0; tier < 4; tier++) {
            test('cube', `gem upgrade ${gemKey}/${tier}`, () => {
                const f = fixture();
                const key = `gem:${gemKey}:${tier}`;
                const next = `gem:${gemKey}:${tier + 1}`;
                material(f, key, 5);
                material(f, next, 2);
                const before = copy(f.profile.stackInventory);
                reserve(f, key);
                check(f.data.ui.cubeRecipe?.type === 'gemUp', 'real recipe detects gemUp');
                craft(f);
                const exact = unchangedStacks(before, f.profile, { [key]: -3, [next]: 1 });
                check(exact, 'all material counts match exact gem upgrade delta');
                if (exact && !f.data.ui.cube.length) result.gemUpgrades++;
                check(f.profile.inventory.length === 0 && !f.data.ui.cube.length, 'upgrade leaves no material equipment instances/reservations');
                const after = copy(f.profile);
                craft(f);
                check(same(after, f.profile), 'second gem craft cannot replay');
            });
        }
        test('cube', `top gem ${gemKey} cannot upgrade`, () => {
            const f = fixture();
            const key = `gem:${gemKey}:4`;
            material(f, key, 3);
            reserve(f, key);
            const before = copy(f.profile);
            check(f.data.ui.cubeRecipe === null, 'perfect gems have no upgrade recipe');
            craft(f);
            check(same(before, f.profile) && f.data.ui.cube.length === 3, 'top-tier attempt consumes nothing');
        });
    }
    RUNES.slice(0, -1).forEach((rune, index) => {
        test('cube', `rune upgrade ${rune.key}`, () => {
            const f = fixture();
            const key = `rune:${rune.key}`;
            const next = `rune:${RUNES[index + 1].key}`;
            material(f, key, 5);
            material(f, next, 2);
            const before = copy(f.profile.stackInventory);
            reserve(f, key);
            check(f.data.ui.cubeRecipe?.type === 'runeUp', 'real recipe detects runeUp');
            craft(f);
            const exact = unchangedStacks(before, f.profile, { [key]: -3, [next]: 1 });
            check(exact, 'all material counts match exact rune upgrade delta');
            if (exact && !f.data.ui.cube.length) result.runeUpgrades++;
            const after = copy(f.profile);
            craft(f);
            check(same(after, f.profile), 'second rune craft cannot replay');
        });
    });
    test('cube', 'highest rune cannot upgrade', () => {
        const f = fixture();
        const key = `rune:${RUNES[RUNES.length - 1].key}`;
        material(f, key, 3);
        reserve(f, key);
        const before = copy(f.profile);
        check(f.data.ui.cubeRecipe === null, 'highest rune has no recipe');
        craft(f);
        check(same(before, f.profile) && f.data.ui.cube.length === 3, 'top rune craft consumes nothing');
    });

    for (const type of ['rerollRare', 'socket', 'unique']) {
        test('cube', `real ${type} craft consumes only exact inputs`, () => {
            const f = fixture();
            const inputs = [];
            const count = type === 'unique' ? 5 : 1;
            for (let i = 0; i < count; i++) {
                const item = grant(f, equipment(f, 'staff1', type === 'socket' ? 'normal' : 'rare', 40));
                inputs.push(item);
                f.system.cubeAdd(item.id);
            }
            const sentinel = grant(f, equipment(f, 'ring0', 'magic'));
            material(f, 'gem:diamond:4', 4);
            material(f, 'rune:El', 2);
            reserve(f, 'gem:diamond:4', type === 'socket' ? 1 : 2);
            if (type === 'socket') reserve(f, 'rune:El', 1);
            const before = copy(f.profile.stackInventory);
            check(f.data.ui.cubeRecipe?.type === type, 'real expected recipe selected');
            craft(f);
            check(unchangedStacks(before, f.profile, { 'gem:diamond:4': type === 'socket' ? -1 : -2,
                'rune:El': type === 'socket' ? -1 : 0 }), 'only exact material inputs consumed');
            check(f.profile.inventory.includes(sentinel), 'unrelated equipment survives');
            const output = f.profile.inventory.filter((item) => item.id !== sentinel.id);
            check(output.length === 1, 'exactly one equipment result');
            if (type === 'socket') {
                check(output[0] === inputs[0], 'socket craft preserves original equipment identity');
                check(output[0]?.sockets.length >= 1 && output[0]?.sockets.length <= Math.min(3, BASE_BY_KEY.staff1.sockets)
                    && output[0].sockets.every((socket) => socket === null), 'socket craft creates legal empty holes');
            } else {
                check(inputs.every((item) => !f.profile.inventory.some((entry) => entry.id === item.id)), 'every equipment input consumed once');
                if (type === 'rerollRare') {
                    check(output[0]?.rarity === 'rare' && output[0]?.baseKey === inputs[0].baseKey
                        && output[0]?.ilvl === inputs[0].ilvl && output[0]?.affixes.length > 0, 'reroll preserves base/ilvl and creates real rare affixes');
                } else check(output[0]?.rarity === 'unique' && !!output[0]?.uniqueKey, 'unique craft produces real catalog unique');
            }
            check(!f.data.ui.cube.length && f.data.ui.cubeRecipe === null, 'craft clears selection');
            const after = copy(f.profile);
            craft(f);
            check(same(after, f.profile), 'equipment craft cannot be replayed');
        });
    }

    for (const spec of [
        { name: 'leaf exact two holes', base: 'staff0', holes: 2, runes: ['Tir', 'Ral'], leaf: true },
        { name: 'leaf reversed order', base: 'staff0', holes: 2, runes: ['Ral', 'Tir'], leaf: false },
        { name: 'leaf extra hole', base: 'staff1', holes: 3, runes: ['Tir', 'Ral', 'El'], leaf: false },
        { name: 'leaf only one hole', base: 'staff0', holes: 1, runes: ['Tir', 'Ral'], leaf: false },
        { name: 'leaf wrong base', base: 'sword0', holes: 2, runes: ['Tir', 'Ral'], leaf: false },
        { name: 'leaf magic base', base: 'staff0', holes: 2, rarity: 'magic', runes: ['Tir', 'Ral'], leaf: false },
    ]) {
        test('cube', spec.name, () => {
            const f = fixture();
            const item = grant(f, equipment(f, spec.base, spec.rarity || 'normal', 24, spec.holes));
            spec.runes.forEach((key) => grant(f, makeRune(key)));
            const before = copy(f.profile.stackInventory);
            spec.runes.forEach((key) => f.system.socketGem(item.id, `stack:rune:${key}`));
            check((item.runeword?.key === 'leaf') === spec.leaf, 'real runeword order/base/rarity/hole rule');
            check(same(item.sockets.map((socket) => socket?.key), spec.runes.slice(0, spec.holes)), 'sockets retain insertion order');
            const delta = {};
            spec.runes.slice(0, spec.holes).forEach((key) => { delta[`rune:${key}`] = (delta[`rune:${key}`] || 0) - 1; });
            check(unchangedStacks(before, f.profile, delta), 'only successfully inserted runes consumed');
        });
    }

    for (const classId of ['sorceress', 'paladin', 'berserker', 'druid']) {
        test('tutorial', `full real tutorial receipts ${classId}`, () => {
            const f = fixture({ classId, tutorial: true, run: true });
            const guide = f.system.tutorial;
            earnRewards(f);
            REWARDS.forEach((key, index) => {
                pickupReward(f, key);
                check(Object.values(guide.data.received).filter(Boolean).length === index + 1, `receipt count after ${key}`);
            });
            check(guide.data.receiptVersion === 1 && guide.data.step === 'inspect', 'seven receipts advance pickup without material instances');
            const owned = [...f.profile.inventory, ...f.profile.stash, ...Object.values(f.profile.equipment)];
            check(MATERIAL_REWARDS.every((key) => !owned.some((item) => item?.id === guide.data.ids[key]))
                && !owned.some(materialKey), 'all five tutorial material identities live only in receipt ledger');
            check(totalStacks(f.profile) === 5 && stackCount(f.profile, 'gem:ruby:0') === 3, 'five actual material units received');
            guide.inspect(guide.data.ids.sample);
            check(guide.data.step === 'affixes', 'real inspect progresses');
            guide.next();
            f.system.equip(guide.data.ids.sample);
            check(guide.data.step === 'socket1', 'real equip progresses to first socket');
            const base = guide.find(guide.data.ids.base);
            const caster = ['sorceress', 'druid'].includes(classId);
            const second = caster ? 'Ral' : 'El';
            const beforeWrong = copy(f.profile);
            f.system.socketGem(base.id, `stack:rune:${second}`);
            f.system.socketGem(base.id, 'stack:gem:ruby:0');
            check(same(beforeWrong, f.profile), 'wrong first rune and tutorial gem fail without spending');
            check(f.toasts.some((toast) => toast.text.includes('教学镶嵌请按顺序')), 'wrong socket has original tutorial reason');
            f.system.socketGem(base.id, 'stack:rune:Tir');
            check(guide.data.step === 'socket2' && guide.data.consumed.rune1 === true, 'correct first rune consumes its receipt');
            const afterFirst = copy(f.profile);
            f.system.socketGem(base.id, 'stack:gem:ruby:0');
            check(same(afterFirst, f.profile), 'wrong second socket also fails atomically');
            f.system.socketGem(base.id, `stack:rune:${second}`);
            check(base.sockets.length === 2 && base.runeword?.key === (caster ? 'leaf' : 'steel')
                && guide.data.step === 'runeword', 'correct two-socket sequence forms real class runeword');
            check(guide.data.consumed.rune1 && guide.data.consumed.rune2, 'both rune receipts consumed');
            guide.next();
            guide.next();
            check(guide.data.step === 'cube', 'real next transitions reach cube');
            f.system.cubeAddMaterial('gem:ruby:0');
            const beforeBadCraft = copy(f.profile);
            craft(f);
            check(same(beforeBadCraft, f.profile) && guide.data.step === 'cube', 'incomplete tutorial craft is rejected without debit/progress');
            reserve(f, 'gem:ruby:0', 2);
            const reservations = f.data.ui.cube;
            check(reservations.length === 3 && new Set(reservations.map((unit) => unit.tutorialId)).size === 3
                && ['gem1', 'gem2', 'gem3'].every((key) => reservations.some((unit) => unit.tutorialId === guide.data.ids[key])), 'three distinct tutorial gem receipts reserved');
            check(stackCount(f.profile, 'gem:ruby:0') === 3, 'teaching reservation does not spend gems');
            craft(f);
            check(stackCount(f.profile, 'gem:ruby:0') === 0 && stackCount(f.profile, 'gem:ruby:1') === 1, 'real tutorial cube craft consumes three gems for one upgrade');
            check(guide.data.crafted && guide.data.step === 'finish'
                && MATERIAL_REWARDS.every((key) => guide.data.consumed[key] === true), 'all five material receipts consumed and tutorial craft progresses');
            f.system.flushSave(true);
            check(MATERIAL_REWARDS.every((key) => f.saved.tutorial.consumed[key])
                && f.saved.stackInventory['gem:ruby:1'] === 1, 'consumed receipts and result share same memory snapshot');
            const reload = fixture({ profile: sanitizeProfile(copy(f.saved)), run: true });
            const reloaded = copy(reload.profile);
            reload.system.tutorial.onRun(reload.run);
            reload.system.tutorial.onRun(reload.run);
            check(same(reloaded, reload.profile) && !reload.run.groundItems.length, 'sanitize/repeated onRun do not duplicate ground rewards or counts');
            reload.system.tutorial.next();
            check(reload.profile.tutorial.step === 'done' && !reload.profile.tutorial.active, 'finish progresses to done');
            const done = fixture({ profile: sanitizeProfile(copy(reload.profile)), run: true });
            const doneBefore = copy(done.profile);
            done.system.tutorial.begin();
            done.system.tutorial.onRun(done.run);
            check(same(doneBefore, done.profile) && !done.run.groundItems.length, 'done cannot restart or replenish rewards');
        });
    }

    test('tutorial', 'partial pickup reload restores only unclaimed rewards and skip never replenishes', () => {
        const f = fixture({ tutorial: true, run: true });
        earnRewards(f);
        const claimed = ['sample', 'rune1', 'gem1'];
        claimed.forEach((key) => pickupReward(f, key));
        const oldCounts = copy(f.profile.stackInventory);
        const restored = fixture({ profile: sanitizeProfile(copy(f.saved)), run: true });
        const unclaimed = REWARDS.filter((key) => !claimed.includes(key));
        check(restored.run.groundItems.length === unclaimed.length
            && unclaimed.every((key) => restored.run.groundItems.some((ground) => ground.item.id === restored.profile.tutorial.ids[key])), 'only the four unclaimed rewards restore');
        check(claimed.every((key) => !restored.run.groundItems.some((ground) => ground.item.id === restored.profile.tutorial.ids[key]))
            && same(oldCounts, restored.profile.stackInventory), 'claimed materials neither redrop nor increase');
        const unrelated = makeRune('El');
        restored.system.dropGroundItem(restored.run, unrelated, restored.run.player.x, restored.run.player.y);
        const groundBefore = restored.run.groundItems.map((ground) => ground.item.id).sort();
        restored.system.tutorial.onRun(restored.run);
        restored.system.tutorial.onRun(restored.run);
        check(same(groundBefore, restored.run.groundItems.map((ground) => ground.item.id).sort()), 'repeated restore deduplicates teaching drops and preserves unrelated drops');
        restored.system.tutorial.skip();
        check(restored.profile.tutorial.step === 'skipped' && !restored.profile.tutorial.active, 'real skip deactivates teaching');
        const skipped = fixture({ profile: sanitizeProfile(copy(restored.profile)), run: true });
        const before = copy(skipped.profile);
        skipped.system.tutorial.begin();
        skipped.system.tutorial.onRun(skipped.run);
        check(same(before, skipped.profile) && !skipped.run.groundItems.length, 'skipped partial tutorial never replenishes missing rewards');
        check(same(oldCounts, skipped.profile.stackInventory), 'skip preserves already claimed material quantities');
    });

    test('potion', 'HP threshold is strictly below 30 percent and heals 35 percent', () => {
        const f = fixture({ run: true });
        combatReady(f);
        f.run.stats.maxLife = 100;
        f.run.player.hp = 30;
        f.profile.potions.hp = 3;
        f.system.time = 1000;
        f.system.tryAutoHpPotion(f.run);
        check(f.run.player.hp === 30 && f.profile.potions.hp === 3 && f.run.player.potionCd === 0, 'hp == 0.3 does not drink');
        f.run.player.hp = 29;
        const used = f.system.tryAutoHpPotion(f.run);
        check(used?.ok && f.run.player.hp === 64 && f.profile.potions.hp === 2, 'hp below 0.3 drinks one and restores 35 percent');
        check(f.run.player.potionCd === 1900, '900ms absolute shared cooldown set');
        f.run.player.hp = 10;
        f.system.tryAutoHpPotion(f.run);
        const sameTime = f.system.usePotion('hp');
        check(sameTime.reason === 'cooldown' && f.profile.potions.hp === 2 && f.run.player.hp === 10, 'same timestamp auto and manual cannot drink twice');
        f.system.time = 1899;
        f.system.tryAutoHpPotion(f.run);
        const early = f.system.usePotion('hp');
        check(early.reason === 'cooldown' && f.profile.potions.hp === 2 && f.run.player.hp === 10, '899ms remains blocked');
        f.system.time = 1900;
        const ready = f.system.tryAutoHpPotion(f.run);
        check(ready?.ok && f.profile.potions.hp === 1 && f.run.player.hp === 45, 'exactly 900ms allows another potion');
    });

    test('potion', 'nonlethal real damage triggers red potion, lethal damage never revives', () => {
        for (const lethal of [false, true]) {
            const f = fixture({ run: true });
            combatReady(f);
            Object.assign(f.run.stats, { maxLife: 100, blockChance: 0, reduceDamage: 0, fireRes: 0 });
            f.run.player.hp = lethal ? 10 : 31;
            f.profile.potions.hp = 2;
            const dealt = f.system.damagePlayer(f.run, lethal ? 10 : 2, 'fire', 'regression fixture');
            check(dealt === (lethal ? 10 : 2), 'real damage amount matches unmitigated fixture');
            if (!lethal) {
                check(f.run.player.hp === 64 && f.profile.potions.hp === 1 && !f.run.player.dead, 'nonlethal threshold crossing autoheals once');
            } else {
                f.system.tryAutoHpPotion(f.run);
                const blocked = f.system.usePotion('hp');
                check(f.run.player.hp === 0 && f.run.player.dead && f.data.screen === 'dead'
                    && f.system.state.is('gameOver') && f.profile.deaths === 1, 'lethal hit follows real death path');
                check(f.profile.potions.hp === 2 && blocked.reason === 'blocked', 'no potion consumption or resurrection after lethal damage');
            }
        }
    });

    test('potion', 'valid low-mana cast drinks once, preserves aim, and never double casts', () => {
        const f = fixture({ run: true });
        combatReady(f);
        const skill = getClass(f.profile.classId).skills[0];
        f.system.time = 1000;
        f.run.stats.maxMana = 100;
        f.run.player.mana = 0;
        f.profile.potions.mp = 2;
        f.system.castSkill(0, { x: -3, y: 4 });
        const projectile = f.run.projectiles[0];
        check(f.profile.potions.mp === 1 && f.run.player.mana === 40 - skill.mana, 'one blue potion restores 40 percent then pays original skill cost');
        check(f.skills.length === 1 && f.skills[0].id === skill.id && f.run.projectiles.length === 1, 'one real skill event and one real projectile');
        check(projectile?.sourceSkill === skill.id && near(projectile?.vx, -0.6 * skill.speed)
            && near(projectile?.vy, 0.8 * skill.speed), 'projectile retains original requested aim');
        const after = resources(f);
        f.system.castSkill(0, { x: 1, y: 0 });
        check(same(after, resources(f)), 'same-frame repeated cast spends no second potion/mana and creates no second projectile');
    });

    for (const guard of ['unlearned', 'level', 'cooldown']) {
        test('potion', `invalid skill ${guard} never drinks blue`, () => {
            const f = fixture({ run: true });
            combatReady(f);
            f.run.player.mana = 0;
            f.profile.potions.mp = 2;
            const index = guard === 'level' ? 1 : 0;
            const skill = getClass(f.profile.classId).skills[index];
            if (guard === 'unlearned') f.profile.skills[skill.id] = 0;
            if (guard === 'level') { f.profile.skills[skill.id] = 1; f.profile.level = skill.unlock - 1; }
            if (guard === 'cooldown') f.run.player.skillCd[skill.id] = f.system.time + 1000;
            const before = resources(f);
            f.system.castSkill(index, { x: 0, y: 1 });
            check(same(before, resources(f)), 'invalid cast does not spend potion, mana, or cooldown or emit skill');
            if (guard === 'unlearned') check(f.toasts.some((toast) => toast.text.includes('尚未学习')), 'unlearned reason retained');
            if (guard === 'level') check(f.toasts.some((toast) => toast.text.includes('需要等级')), 'level reason retained');
        });
    }

    test('potion', 'no potion preserves original mana error and manual empty reasons', () => {
        const f = fixture({ run: true });
        combatReady(f);
        f.profile.potions.mp = 0;
        f.profile.potions.hp = 0;
        f.run.player.mana = 0;
        f.run.player.hp = 1;
        const before = resources(f);
        f.system.castSkill(0, { x: 1, y: 0 });
        f.system.tryAutoHpPotion(f.run);
        check(same(before, resources(f)), 'empty inventory neither casts nor heals');
        check(f.toasts.some((toast) => toast.text === '法力不足'), 'original insufficient mana message retained');
        check(f.system.usePotion('mp').reason === 'empty' && f.system.usePotion('hp').reason === 'empty', 'manual empty returns real reasons');
        check(f.toasts.some((toast) => toast.text === '没有法力药水')
            && f.toasts.some((toast) => toast.text === '没有治疗药水'), 'manual empty toasts retained');
    });

    test('potion', 'one insufficient bottle neither chains bottles nor schedules delayed casting', () => {
        const f = fixture({ run: true });
        combatReady(f);
        const skill = getClass(f.profile.classId).skills[0];
        f.run.stats.maxMana = 20;
        f.run.player.mana = 0;
        f.profile.potions.mp = 2;
        f.system.castSkill(0, { x: 0, y: -1 });
        check(f.profile.potions.mp === 1 && f.run.player.mana === 8 && f.run.player.mana < skill.mana, 'small maxMana fixture drinks exactly one insufficient bottle');
        check(!f.skills.length && !f.run.projectiles.length && !f.run.player.skillCd[skill.id], 'failed attempt never casts or starts skill cooldown');
        check(f.toasts.some((toast) => toast.text.includes('已喝一瓶法力药水，但法力仍不足')), 'one-bottle failure explains manual retry');
        // No input/monsters: real updates regenerate enough mana and cross both CDs.
        // A queued/delayed retry would emit a skill, spend mana, or create a projectile.
        for (let frame = 0; frame < 120; frame++) f.system.update(50);
        check(f.system.time === 6000 && f.run.player.mana >= skill.mana, 'real no-input updates reach ready time and sufficient mana');
        check(f.profile.potions.mp === 1 && !f.skills.length && !f.run.projectiles.length
            && !f.run.player.skillCd[skill.id], 'no delayed cast or extra bottle after real updates');
    });

    test('potion', 'red and blue potions mutually lock, including automatic skill fallback', () => {
        const red = fixture({ run: true });
        combatReady(red);
        red.run.player.hp = 1;
        red.run.player.mana = 0;
        const hp = red.profile.potions.hp;
        const mp = red.profile.potions.mp;
        red.system.tryAutoHpPotion(red.run);
        const afterRed = resources(red);
        const blueBlocked = red.system.usePotion('mp');
        red.system.castSkill(0, { x: 1, y: 0 });
        check(red.profile.potions.hp === hp - 1 && red.profile.potions.mp === mp
            && blueBlocked.reason === 'cooldown' && same(afterRed, resources(red)), 'red blocks both manual blue and low-mana cast fallback');
        check(red.toasts.some((toast) => toast.text.includes('红蓝药水共享冷却中')), 'fallback explains shared cooldown');
        const blue = fixture({ run: true });
        combatReady(blue);
        blue.run.player.mana = 0;
        blue.run.player.hp = 1;
        const used = blue.system.usePotion('mp');
        const afterBlue = resources(blue);
        blue.system.tryAutoHpPotion(blue.run);
        const redBlocked = blue.system.usePotion('hp');
        check(used.ok && redBlocked.reason === 'cooldown' && same(afterBlue, resources(blue)), 'blue blocks both automatic and manual red');
    });

    for (const guard of ['paused', 'openPanel', 'dead', 'deadScreen', 'loadingState']) {
        test('potion', `combat protection ${guard}`, () => {
            const f = fixture({ run: true, state: guard === 'loadingState' ? 'loading' : 'playing' });
            f.run.player.hp = 1;
            f.run.player.mana = 0;
            if (guard === 'paused') f.system.state.setState('paused');
            if (guard === 'openPanel') {
                f.system.openPanel('inventory');
                check(f.system.state.is('paused') && f.data.ui.openPanel === 'inventory', 'real openPanel pauses');
                // Also isolate the openPanel gate from the already-tested paused gate.
                f.system.state.setState('playing');
            }
            if (guard === 'dead') f.run.player.dead = true;
            if (guard === 'deadScreen') f.data.screen = 'dead';
            if (guard === 'loadingState') result.loadingStateCases++;
            const before = resources(f);
            const time = f.system.time;
            const elapsed = f.run.elapsed;
            check(!f.system.canCombatAct(f.run), 'real combat gate rejects blocked state');
            const hp = f.system.usePotion('hp');
            const mp = f.system.usePotion('mp');
            f.system.tryAutoHpPotion(f.run);
            f.system.castSkill(0, { x: 1, y: 0 });
            f.system.update(50);
            check(hp.reason === 'blocked' && mp.reason === 'blocked', 'both potion types report blocked');
            check(same(before, resources(f)) && f.system.time === time && f.run.elapsed === elapsed, 'blocked potion/cast/update cannot spend, act, or advance cooldown time');
        });
    }

    test('inventory', 'coverage and isolation invariants', () => {
        check(result.gemUpgrades === 24, 'all six gem families / four upgrades actually succeeded', String(result.gemUpgrades));
        check(result.runeUpgrades === 32, 'all 32 non-top rune upgrades actually succeeded', String(result.runeUpgrades));
        check(loadingPort() === initialLoadingPort, 'global loading singleton never replaced');
        check(fixtures.every((f) => f.system.store.get() === f.data && f.system.world === f.data
            && f.system.tutorial instanceof TutorialGuide && f.system instanceof WorldSystem), 'all cases use actual isolated world/store/tutorial instances');
        check(fixtures.every((f) => !f.data.ui.paid.ready && !f.data.ui.paid.starting
            && !f.data.ui.ads.ready && !f.data.ui.ads.starting), 'no fixture initializes payments or advertisements');
        check(result.memorySaves > 0, 'real tutorial/death save calls reached memory snapshots');
    });
    for (const f of fixtures) {
        result.toastCount += f.toasts.length;
        // Do not call WorldSystem.teardown: it disconnects shared service singletons.
        f.system.events.clear();
    }
    result.failedCases = failures.join('\n');
    return result;
}
