// V1.5 二期：防守生存图「击退全部反扑波次」胜负。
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
    'src/runtime/project-meta.json': { projectId: 'v1-defense-victory' },
    'src/config/battle.json': JSON.parse(fs.readFileSync(path.join(gameRoot, 'src/config/battle.json'), 'utf8')),
};
globalThis.dispatchEvent = () => true;

const { generateRandomBattleMap } = await import('../src/world/randomBattleMap.js');
const { createRandomBattleWorld, updateRandomBattle } = await import('../src/systems/randomBattle.js');
const {
    evaluateRandomBattleOutcome, surviveWaveTally, SURVIVE_WAVES_DEFAULTS, SURVIVE_WAVES_VICTORY,
    randomVictoryFeedback,
} = await import('../src/systems/randomBattleVictory.js');
const reg = await import('../src/config/factions/registry.js');
const { normalizeMeta } = await import('../src/config/campaignExpansion.js');
const { readBattleConfig } = await import('../src/config/ironCrown.js');

const battleConfig = readBattleConfig();
const WL = reg.metaWhitelistOf('iron-crown');

const randomSrc = fs.readFileSync(path.join(gameRoot, 'src/systems/randomBattle.js'), 'utf8');
assert.match(randomSrc, /spawnEnemyUnit\(world, faction, 'assault', waves\.index\)/, '波次出兵应写入 waveId');

function makeP() {
    return {
        factionId: 'iron-crown', hero: 'guard', standby: 'ranger', recruited: [],
        cleared: [1, 2, 3, 4, 5, 6], runs: 0, medals: 0, officerRole: 'guard',
        meta: normalizeMeta({}, WL),
    };
}

function defenseWorld() {
    const generated = generateRandomBattleMap(80808, { enemies: 2, allies: 1, mapArchetype: 'defense' });
    assert.equal(generated.mapMeta.victoryRule, SURVIVE_WAVES_VICTORY);
    return createRandomBattleWorld(battleConfig, makeP(), {
        enemies: 2, allies: 1, mapArchetype: 'defense', biome: 'grassland', pace: 'medium',
    }, generated.map);
}

const w = defenseWorld();
const target = SURVIVE_WAVES_DEFAULTS.waveTarget;
assert.equal(w.objective.type, SURVIVE_WAVES_VICTORY);
assert.equal(w.objective.waveTarget, target);

w.waves = { index: target, nextAt: 999, spawned: target * 2 };
w.enemies.push({ id: 'g1', alive: true, waveId: 0, role: 'guard' });
for (let n = 1; n <= target; n++) {
    w.enemies.push({ id: 'w' + n, alive: true, waveId: n, role: 'assault' });
}
let tally = surviveWaveTally(w);
assert.equal(tally.spawned, target);
assert.ok(tally.cleared < target, '尚有波次兵未清');

for (const e of w.enemies) {
    if (e.waveId > 0) e.alive = false;
}
tally = surviveWaveTally(w);
assert.equal(tally.cleared, target);
assert.ok(tally.repelled, '六波清空应 repelled');
w.objective.victoryCause = SURVIVE_WAVES_VICTORY;
assert.equal(evaluateRandomBattleOutcome(w), 'victory');
assert.match(randomVictoryFeedback(w, 'victory'), /波次/);

const live = defenseWorld();
live.waves = { index: target, nextAt: 999 };
for (let n = 1; n <= target; n++) {
    live.enemies.push({ id: 'lw' + n, alive: false, waveId: n });
}
updateRandomBattle(live, battleConfig, 0.05);
assert.equal(live.outcome, 'victory');
assert.equal(live.report.victoryMode, SURVIVE_WAVES_VICTORY);
assert.equal(live.report.wavesCleared, target);

const stalled = defenseWorld();
stalled.waves = { index: target, nextAt: 999 };
for (let n = 1; n < target; n++) {
    stalled.enemies.push({ id: 's' + n, alive: false, waveId: n });
}
stalled.enemies.push({ id: 's-last', alive: true, waveId: target });
assert.equal(evaluateRandomBattleOutcome(stalled), '', '末波仍有反扑兵时不应胜');

const guardOnly = defenseWorld();
guardOnly.waves = { index: 1, nextAt: 999 };
guardOnly.enemies.push({ id: 'gd', alive: true, waveId: 0, role: 'guard' });
tally = surviveWaveTally(guardOnly);
assert.equal(tally.cleared, 1, '无 waveId 的守军不阻塞该波清空计数');
assert.ok(!tally.repelled, '仅出一波且未达目标波次不应胜');

const smash = defenseWorld();
for (const s of smash.structures.filter(x => x.team === 'enemy')) { s.alive = false; s.hp = 0; }
updateRandomBattle(smash, battleConfig, 0.05);
assert.equal(smash.outcome, 'victory');
assert.equal(smash.objective.victoryCause, 'destroy-all');

console.log('self-test-v1-defense-victory: ok');