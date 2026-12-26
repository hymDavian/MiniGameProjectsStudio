// 大厅胜负条件下拉：覆盖地图默认 rule，并驱动 bossRaid 等运行时开关。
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
    'src/runtime/project-meta.json': { projectId: 'v1-victory-lobby' },
    'src/config/battle.json': JSON.parse(fs.readFileSync(path.join(gameRoot, 'src/config/battle.json'), 'utf8')),
};
globalThis.dispatchEvent = () => true;

const { generateRandomBattleMap } = await import('../src/world/randomBattleMap.js');
const { createRandomBattleWorld } = await import('../src/systems/randomBattle.js');
const {
    LOBBY_VICTORY_MAP_DEFAULT, resolveLobbyVictoryRule, applyLobbyVictoryToMeta,
    CONTROL_HOLD_VICTORY, BOSS_KILL_VICTORY, DEFAULT_DESTROY_VICTORY,
} = await import('../src/systems/randomBattleVictory.js');
const { MAP_ARCHETYPES } = await import('../src/config/randomBattleMapPool.js');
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

assert.equal(resolveLobbyVictoryRule(MAP_ARCHETYPES.highland, LOBBY_VICTORY_MAP_DEFAULT), CONTROL_HOLD_VICTORY);
assert.equal(resolveLobbyVictoryRule(MAP_ARCHETYPES.standard, LOBBY_VICTORY_MAP_DEFAULT), DEFAULT_DESTROY_VICTORY);
assert.equal(resolveLobbyVictoryRule(MAP_ARCHETYPES.standard, CONTROL_HOLD_VICTORY), CONTROL_HOLD_VICTORY);

const stdHold = generateRandomBattleMap(50505, {
    enemies: 2, allies: 1, mapArchetype: 'standard', victoryRule: CONTROL_HOLD_VICTORY,
});
assert.equal(stdHold.mapMeta.victoryRule, CONTROL_HOLD_VICTORY);
assert.equal(stdHold.mapMeta.bossRaid, false);

const stdBoss = generateRandomBattleMap(50505, {
    enemies: 2, allies: 1, mapArchetype: 'standard', victoryRule: BOSS_KILL_VICTORY,
});
assert.equal(stdBoss.mapMeta.victoryRule, BOSS_KILL_VICTORY);
assert.equal(stdBoss.mapMeta.bossRaid, true);

const bossDefault = generateRandomBattleMap(50505, {
    enemies: 2, allies: 1, mapArchetype: 'boss', victoryRule: LOBBY_VICTORY_MAP_DEFAULT,
});
assert.equal(bossDefault.mapMeta.victoryRule, BOSS_KILL_VICTORY);
assert.equal(bossDefault.mapMeta.bossRaid, true);

const bossOverride = generateRandomBattleMap(50505, {
    enemies: 2, allies: 1, mapArchetype: 'boss', victoryRule: DEFAULT_DESTROY_VICTORY,
});
assert.equal(bossOverride.mapMeta.victoryRule, DEFAULT_DESTROY_VICTORY);
assert.equal(bossOverride.mapMeta.bossRaid, false);

const meta = { victoryRule: 'destroy-all', bossRaid: false };
applyLobbyVictoryToMeta(meta, MAP_ARCHETYPES.standard, BOSS_KILL_VICTORY);
assert.equal(meta.victoryRule, BOSS_KILL_VICTORY);
assert.equal(meta.bossRaid, true);

const world = createRandomBattleWorld(battleConfig, makeP(), {
    enemies: 2, allies: 1, mapArchetype: 'standard', victoryRule: BOSS_KILL_VICTORY,
}, stdBoss.map);
assert.equal(world.objective.type, BOSS_KILL_VICTORY);
assert.ok(world.raidBossId, '标准图选手首领胜应生成 raidBoss');

console.log('self-test-v1-victory-lobby: ok');