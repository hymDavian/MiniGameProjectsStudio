// V1.5 二期：首领挑战图「击败中央 RAID 首领」胜负。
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
    'src/runtime/project-meta.json': { projectId: 'v1-boss-victory' },
    'src/config/battle.json': JSON.parse(fs.readFileSync(path.join(gameRoot, 'src/config/battle.json'), 'utf8')),
};
globalThis.dispatchEvent = () => true;

const { generateRandomBattleMap } = await import('../src/world/randomBattleMap.js');
const { createRandomBattleWorld, updateRandomBattle } = await import('../src/systems/randomBattle.js');
const {
    evaluateRandomBattleOutcome, raidBossOf, raidBossDefeated, BOSS_KILL_VICTORY, bossKillConfigOf,
    randomVictoryFeedback,
} = await import('../src/systems/randomBattleVictory.js');
const reg = await import('../src/config/factions/registry.js');
const { normalizeMeta } = await import('../src/config/campaignExpansion.js');
const { readBattleConfig } = await import('../src/config/ironCrown.js');
const { NEUTRAL_MONSTERS } = await import('../src/config/neutralMonsters.js');

const battleConfig = readBattleConfig();
const WL = reg.metaWhitelistOf('iron-crown');

const randomSrc = fs.readFileSync(path.join(gameRoot, 'src/systems/randomBattle.js'), 'utf8');
assert.match(randomSrc, /boss\.raidBoss = true/, '首领挑战应标记 raidBoss');
assert.match(randomSrc, /spawnBossRaidCamp/, '应有中央首领营地生成');

function makeP() {
    return {
        factionId: 'iron-crown', hero: 'guard', standby: 'ranger', recruited: [],
        cleared: [1, 2, 3, 4, 5, 6], runs: 0, medals: 0, officerRole: 'guard',
        meta: normalizeMeta({}, WL),
    };
}

function bossWorld() {
    const generated = generateRandomBattleMap(70707, { enemies: 2, allies: 1, mapArchetype: 'boss' });
    assert.equal(generated.mapMeta.victoryRule, BOSS_KILL_VICTORY);
    assert.equal(generated.mapMeta.bossRaid, true);
    return createRandomBattleWorld(battleConfig, makeP(), {
        enemies: 2, allies: 1, mapArchetype: 'boss', biome: 'grassland', pace: 'medium',
    }, generated.map);
}

const std = createRandomBattleWorld(battleConfig, makeP(), { enemies: 2, allies: 1, mapArchetype: 'standard' },
    generateRandomBattleMap(70707, { mapArchetype: 'standard' }).map);
assert.equal(std.objective.type, 'destroy-all');
assert.ok(!raidBossOf(std), '标准图无 raidBoss');

const w = bossWorld();
assert.equal(w.objective.type, BOSS_KILL_VICTORY);
const boss = raidBossOf(w);
assert.ok(boss && boss.alive && boss.raidBoss, '开局应生成中央 raidBoss');
assert.ok(boss.maxHealth >= Math.round((NEUTRAL_MONSTERS[boss.kind] || { hp: boss.maxHealth }).hp * bossKillConfigOf(w).bossHpMul * 0.95),
    '首领生命应按 bossHpMul 放大');

boss.alive = false;
boss.health = 0;
w.raidBossDefeated = true;
assert.ok(raidBossDefeated(w));
assert.equal(evaluateRandomBattleOutcome(w), 'victory');
assert.match(randomVictoryFeedback(w, 'victory'), /击败/);

const live = bossWorld();
const lb = raidBossOf(live);
assert.ok(lb);
lb.alive = false;
lb.health = 0;
live.raidBossDefeated = true;
updateRandomBattle(live, battleConfig, 0.05);
assert.equal(live.outcome, 'victory');
assert.equal(live.report.victoryMode, BOSS_KILL_VICTORY);
assert.ok(live.report.raidBossName);

const smash = bossWorld();
for (const s of smash.structures.filter(x => x.team === 'enemy')) { s.alive = false; s.hp = 0; }
updateRandomBattle(smash, battleConfig, 0.05);
assert.equal(smash.outcome, 'victory');
assert.equal(smash.objective.victoryCause, 'destroy-all');

console.log('self-test-v1-boss-victory: ok');