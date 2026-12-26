// V1.5 二期：资源争夺图「资源领先」计时胜 + 拆建筑胜负仍可用。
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
    'src/runtime/project-meta.json': { projectId: 'v1-resource-victory' },
    'src/config/battle.json': JSON.parse(fs.readFileSync(path.join(gameRoot, 'src/config/battle.json'), 'utf8')),
};
globalThis.dispatchEvent = () => true;

const { generateRandomBattleMap } = await import('../src/world/randomBattleMap.js');
const { createRandomBattleWorld, updateRandomBattle } = await import('../src/systems/randomBattle.js');
const {
    evaluateRandomBattleOutcome, RESOURCE_VICTORY_DEFAULTS, deliveredResourceScore,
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

function resourceWorld() {
    const generated = generateRandomBattleMap(90909, { enemies: 2, allies: 1, mapArchetype: 'resource', pace: 'medium' });
    assert.equal(generated.mapMeta.victoryRule, 'resource-lead');
    return createRandomBattleWorld(battleConfig, makeP(), {
        enemies: 2, allies: 1, mapArchetype: 'resource', biome: 'grassland', pace: 'medium',
    }, generated.map);
}

const stdGen = generateRandomBattleMap(90909, { enemies: 2, allies: 1, mapArchetype: 'standard' });
const std = createRandomBattleWorld(battleConfig, makeP(), { enemies: 2, allies: 1, mapArchetype: 'standard' }, stdGen.map);
assert.equal(std.objective.type, 'destroy-all', '标准图目标仍为拆建筑');

const w = resourceWorld();
assert.equal(w.objective.type, 'resource-lead', '资源图开局目标类型');
assert.ok(w.objective.holdTarget > 0, '应有领先计时上限');

const points = w.structures.filter(s => s.alive && ['mine', 'lumberCamp', 'pass'].includes(s.kind));
assert.ok(points.length >= 3, '资源图应有多个可争夺野外点');

for (const p of points) {
    p.team = 'player';
    p.capture = 1;
}
w.economy.deliveredGold = RESOURCE_VICTORY_DEFAULTS.minDeliveredScore + 50;
w.elapsed = RESOURCE_VICTORY_DEFAULTS.minElapsed + 5;
assert.ok(deliveredResourceScore(w) >= RESOURCE_VICTORY_DEFAULTS.minDeliveredScore, '运回分应达标');

w.objective.heldSeconds = RESOURCE_VICTORY_DEFAULTS.holdSeconds;
assert.equal(evaluateRandomBattleOutcome(w), 'victory', '占点+运回+计时满应评估为胜');

const live = resourceWorld();
for (const p of live.structures.filter(s => s.alive && ['mine', 'lumberCamp', 'pass'].includes(s.kind))) {
    p.team = 'player';
    p.capture = 1;
}
live.economy.deliveredGold = RESOURCE_VICTORY_DEFAULTS.minDeliveredScore + 80;
live.elapsed = RESOURCE_VICTORY_DEFAULTS.minElapsed + 10;
live.objective.heldSeconds = RESOURCE_VICTORY_DEFAULTS.holdSeconds;
updateRandomBattle(live, battleConfig, 0.05);
assert.equal(live.outcome, 'victory', 'update 后应落结果');
assert.equal(live.report.victoryMode, 'resource-lead', '战报应标记 resource-lead');
assert.match(live.feedback || '', /资源领先/);

const smash = resourceWorld();
const enemies = smash.structures.filter(s => s.team === 'enemy');
for (const s of enemies) { s.alive = false; s.hp = 0; }
updateRandomBattle(smash, battleConfig, 0.05);
assert.equal(smash.outcome, 'victory', '资源图仍可拆光敌寨取胜');
assert.equal(smash.objective.victoryCause, 'destroy-all');

console.log('self-test-v1-resource-victory: ok');