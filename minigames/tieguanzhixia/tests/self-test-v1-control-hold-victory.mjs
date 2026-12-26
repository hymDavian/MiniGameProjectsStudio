// V1.5 二期：高地/隘口图「占点计时」胜负（不含运回资源分）。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const gameRoot = path.resolve(here, '..');

const mem = new Map();
globalThis.localStorage = {
    getItem: k => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => { mem.set(k, String(v)); },
    removeItem: k => { mem.delete(k); },
};
globalThis.window = globalThis;
globalThis.window.__PM_PROJECT_CONFIGS__ = {
    'src/runtime/project-meta.json': { projectId: 'v1-control-hold' },
    'src/config/battle.json': JSON.parse(fs.readFileSync(path.join(gameRoot, 'src/config/battle.json'), 'utf8')),
};
globalThis.dispatchEvent = () => true;

const { generateRandomBattleMap } = await import('../src/world/randomBattleMap.js');
const { createRandomBattleWorld, updateRandomBattle } = await import('../src/systems/randomBattle.js');
const {
    evaluateRandomBattleOutcome, CONTROL_HOLD_VICTORY, CONTROL_HOLD_DEFAULTS,
    stepControlHoldProgress, randomVictoryFeedback,
} = await import('../src/systems/randomBattleVictory.js');
const reg = await import('../src/config/factions/registry.js');
const { normalizeMeta } = await import('../src/config/campaignExpansion.js');
const { readBattleConfig } = await import('../src/config/ironCrown.js');

const battleConfig = readBattleConfig();
const WL = reg.metaWhitelistOf('iron-crown');

function makeP() {
    return {
        factionId: 'iron-crown', hero: 'guard', standby: 'ranger', recruited: [],
        cleared: [1, 2, 3, 4, 5, 6], runs: 0, medals: 0, officerRole: 'guard',
        meta: normalizeMeta({}, WL),
    };
}

function holdWorld(archetype) {
    const generated = generateRandomBattleMap(60606, { enemies: 2, allies: 1, mapArchetype: archetype });
    assert.equal(generated.mapMeta.victoryRule, CONTROL_HOLD_VICTORY);
    return createRandomBattleWorld(battleConfig, makeP(), {
        enemies: 2, allies: 1, mapArchetype: archetype, biome: 'grassland', pace: 'medium',
    }, generated.map);
}

const high = holdWorld('highland');
const choke = holdWorld('choke');
assert.equal(high.objective.type, CONTROL_HOLD_VICTORY);
assert.equal(choke.objective.type, CONTROL_HOLD_VICTORY);

function occupyMajority(w) {
    const points = w.structures.filter(s => s.alive && ['mine', 'lumberCamp', 'pass'].includes(s.kind));
    assert.ok(points.length >= 2, '应有可争夺野外点');
    for (const p of points) {
        p.team = 'player';
        p.capture = 1;
    }
}

const w = holdWorld('highland');
occupyMajority(w);
w.elapsed = CONTROL_HOLD_DEFAULTS.minElapsed + 5;
w.objective.heldSeconds = CONTROL_HOLD_DEFAULTS.holdSeconds - 0.1;
stepControlHoldProgress(w, 0.2);
assert.ok(w.objective.heldSeconds >= CONTROL_HOLD_DEFAULTS.holdSeconds);
assert.equal(evaluateRandomBattleOutcome(w), 'victory');
assert.match(randomVictoryFeedback(w, 'victory'), /占点/);

const loseHold = holdWorld('highland');
occupyMajority(loseHold);
loseHold.elapsed = CONTROL_HOLD_DEFAULTS.minElapsed + 5;
loseHold.objective.heldSeconds = 10;
const owned = loseHold.structures.find(s => s.kind === 'mine');
if (owned) { owned.team = 'neutral'; owned.capture = 0; }
stepControlHoldProgress(loseHold, 1);
assert.ok(loseHold.objective.heldSeconds < CONTROL_HOLD_DEFAULTS.holdSeconds);
assert.equal(evaluateRandomBattleOutcome(loseHold), '');

const live = holdWorld('choke');
occupyMajority(live);
live.elapsed = CONTROL_HOLD_DEFAULTS.minElapsed + 10;
live.objective.heldSeconds = CONTROL_HOLD_DEFAULTS.holdSeconds;
updateRandomBattle(live, battleConfig, 0.05);
assert.equal(live.outcome, 'victory');
assert.equal(live.report.victoryMode, CONTROL_HOLD_VICTORY);

const resource = createRandomBattleWorld(battleConfig, makeP(), { mapArchetype: 'resource' },
    generateRandomBattleMap(60606, { mapArchetype: 'resource' }).map);
assert.notEqual(resource.objective.type, CONTROL_HOLD_VICTORY, '资源图仍走 resource-lead');

const smash = holdWorld('highland');
for (const s of smash.structures.filter(x => x.team === 'enemy')) { s.alive = false; s.hp = 0; }
updateRandomBattle(smash, battleConfig, 0.05);
assert.equal(smash.outcome, 'victory');
assert.equal(smash.objective.victoryCause, 'destroy-all');

console.log('self-test-v1-control-hold-victory: ok');