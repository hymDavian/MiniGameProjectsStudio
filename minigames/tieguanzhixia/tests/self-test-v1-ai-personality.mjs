// V1.5 随机战 AI 性格：守备/波次/出兵表随性格变化。
import assert from 'node:assert/strict';
import {
    assignEnemyPersonalities, enemyAiForFaction, enemySpawnOrderForFaction, enemyProductionInterval,
    averageEnemyWaveInterval,
} from '../src/systems/randomBattleAiPersonality.js';
import { RANDOM_BATTLE } from '../src/config/randomBattle.js';

function mockWorld(seed, personalities) {
    const world = {
        options: { seed },
        mapMeta: { waveIntervalMul: 1 },
        factions: personalities.map((p, i) => ({ id: 'enemy' + (i + 1), team: 'enemy', name: '营' + (i + 1), personality: p })),
    };
    return world;
}

const world = { options: { seed: 31337 }, factions: [{ id: 'enemy1', team: 'enemy' }, { id: 'enemy2', team: 'enemy' }] };
assignEnemyPersonalities(world, { enemyPersonality: 'turtle' });
assert.equal(world.factions[0].personality, 'turtle');
assert.equal(enemyAiForFaction(world, 'enemy1').guardPerBase, 4);
assert.deepEqual(enemySpawnOrderForFaction(world, 'enemy1').slice(0, 2), ['grunt', 'grunt']);
assert.ok(enemyProductionInterval(world, 'enemy1') > RANDOM_BATTLE.production.interval);

const turtleWorld = mockWorld(1, ['turtle', 'turtle']);
const rushWorld = mockWorld(1, ['rush', 'rush']);
assert.ok(averageEnemyWaveInterval(rushWorld) < averageEnemyWaveInterval(turtleWorld));

console.log('self-test-v1-ai-personality: ok');