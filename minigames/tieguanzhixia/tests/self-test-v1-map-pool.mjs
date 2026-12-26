// V1.5 随机对战图池：地图类型与地貌主题改变地形/点位/背景色。
import assert from 'node:assert/strict';
import { generateRandomBattleMap } from '../src/world/randomBattleMap.js';
import { MAP_ARCHETYPES } from '../src/config/randomBattleMapPool.js';

const seed = 424242;
const base = generateRandomBattleMap(seed, { enemies: 2, allies: 1 });
assert.ok(base && base.map, '标准图应能生成');

const island = generateRandomBattleMap(seed, { enemies: 2, allies: 1, mapArchetype: 'island' });
const standardWater = (base.terrain.water || []).length;
const islandWater = (island.terrain.water || []).length;
assert.ok(islandWater >= standardWater, '岛屿图湖泊应不少于标准图（同种子）');
assert.equal(island.mapMeta.archetypeId, 'island');

const resource = generateRandomBattleMap(seed, { enemies: 2, allies: 1, mapArchetype: 'resource' });
assert.ok((resource.points || []).length >= (base.points || []).length, '资源图野外分点应更密');

const forest = generateRandomBattleMap(seed, { enemies: 2, allies: 1, biome: 'forest' });
assert.equal(forest.map.background, '#6b9468');
assert.equal(forest.mapMeta.biomeId, 'forest');

for (const arch of Object.keys(MAP_ARCHETYPES)) {
    const gen = generateRandomBattleMap(seed + arch.length, { enemies: 2, allies: 1, mapArchetype: arch });
    assert.ok(gen && gen.mapMeta && gen.mapMeta.archetypeId === arch, '图类型应写入 mapMeta: ' + arch);
}

assert.equal(resource.mapMeta.victoryRule, 'resource-lead', '资源图应写入 resource-lead 胜负');

const defense = generateRandomBattleMap(seed, { enemies: 2, allies: 1, mapArchetype: 'defense' });
assert.equal(defense.mapMeta.victoryRule, 'survive-waves', '防守生存图应写入 survive-waves 胜负');

const bossMap = generateRandomBattleMap(seed, { enemies: 2, allies: 1, mapArchetype: 'boss' });
assert.equal(bossMap.mapMeta.victoryRule, 'boss-kill', '首领挑战图应写入 boss-kill 胜负');
assert.equal(bossMap.mapMeta.bossRaid, true);

const highland = generateRandomBattleMap(seed, { enemies: 2, allies: 1, mapArchetype: 'highland' });
assert.equal(highland.mapMeta.victoryRule, 'control-hold', '高地要塞应为占点计时胜');

const trio = generateRandomBattleMap(seed, { enemies: 2, allies: 0, mapArchetype: 'trio' });
assert.equal(trio.mapMeta.victoryRule, 'last-standing');
assert.equal(trio.mapMeta.diplomacyFfa, true);
const standardRule = generateRandomBattleMap(seed, { enemies: 2, allies: 1, mapArchetype: 'standard' });
assert.equal(standardRule.mapMeta.victoryRule, 'destroy-all', '标准图仍为拆建筑胜负');

const fast = generateRandomBattleMap(seed, { enemies: 2, allies: 1, pace: 'fast' });
const slow = generateRandomBattleMap(seed, { enemies: 2, allies: 1, pace: 'slow' });
assert.equal(fast.mapMeta.paceId, 'fast');
assert.ok(fast.map.width <= slow.map.width, '快节奏地图宽度应不大于大图运营（同种子）');

console.log('self-test-v1-map-pool: ok');