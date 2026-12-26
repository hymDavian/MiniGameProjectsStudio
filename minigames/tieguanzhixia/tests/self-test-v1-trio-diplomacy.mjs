// 三方混战：临时结盟 + 末家存活胜负。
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
    'src/runtime/project-meta.json': { projectId: 'v1-trio-diplomacy' },
    'src/config/battle.json': JSON.parse(fs.readFileSync(path.join(gameRoot, 'src/config/battle.json'), 'utf8')),
};
globalThis.dispatchEvent = () => true;

const { generateRandomBattleMap } = await import('../src/world/randomBattleMap.js');
const { createRandomBattleWorld, updateRandomBattle } = await import('../src/systems/randomBattle.js');
const {
    initRandomDiplomacy, areHostile, areAllied, stepRandomDiplomacy, livingKeepFactions, shouldUseTrioDiplomacy,
    noteDiplomacyDamage, pairKey,
} = await import('../src/systems/randomBattleDiplomacy.js');
const {
    evaluateRandomBattleOutcome, LAST_STANDING_VICTORY, DEFAULT_DESTROY_VICTORY,
} = await import('../src/systems/randomBattleVictory.js');
const { healNearby } = await import('../src/systems/healing.js');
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

const gen = generateRandomBattleMap(30303, { enemies: 2, allies: 0, mapArchetype: 'trio' });
assert.equal(gen.mapMeta.diplomacyFfa, true);
assert.equal(gen.mapMeta.victoryRule, LAST_STANDING_VICTORY);

const world = createRandomBattleWorld(battleConfig, makeP(), {
    enemies: 2, allies: 0, mapArchetype: 'trio',
}, gen.map);
assert.ok(shouldUseTrioDiplomacy(world));
assert.ok(world.diplomacy && world.diplomacy.enabled);
assert.equal(world.objective.type, LAST_STANDING_VICTORY);

assert.ok(areHostile(world, 'enemy1', 'player'));
assert.ok(areHostile(world, 'enemy1', 'enemy2'));

world.diplomacy.pacts.push({ a: 'enemy1', b: 'enemy2', until: 9999 });
assert.ok(areAllied(world, 'enemy1', 'enemy2'));
assert.ok(!areHostile(world, 'enemy1', 'enemy2'));

const e2keep = world.structures.find(s => s.id === 'enemy2-keep');
assert.ok(e2keep);
e2keep.alive = false;
e2keep.hp = 0;
const e1keep = world.structures.find(s => s.id === 'enemy1-keep');
e1keep.alive = false;
e1keep.hp = 0;

const alive = livingKeepFactions(world);
assert.equal(alive.length, 1);
assert.equal(alive[0].team, 'player');
assert.equal(evaluateRandomBattleOutcome(world), 'victory');

const live = createRandomBattleWorld(battleConfig, makeP(), { enemies: 2, allies: 0, mapArchetype: 'trio' }, gen.map);
live.structures.filter(s => s.team === 'enemy').forEach(s => { s.alive = false; s.hp = 0; });
updateRandomBattle(live, battleConfig, 0.05);
assert.equal(live.outcome, 'victory');

const pactWorld = createRandomBattleWorld(battleConfig, makeP(), { enemies: 2, allies: 0, mapArchetype: 'trio' }, gen.map);
pactWorld.elapsed = 100;
for (let i = 0; i < 20; i++) stepRandomDiplomacy(pactWorld, 10);

function isolateCampFight(targetWorld) {
    const hero = targetWorld.hero;
    if (hero) { hero.x = -4000; hero.y = -4000; }
    for (const unit of targetWorld.allies || []) {
        unit.alive = false;
        unit.x = -4000;
        unit.y = -4000;
    }
    const officer = targetWorld.officer || (targetWorld.roster && targetWorld.roster.officer);
    if (officer) { officer.alive = false; officer.x = -4000; officer.y = -4000; }
    const e1 = (targetWorld.enemies || []).find(item => item.alive && item.faction === 'enemy1' && !item.neutral);
    const e2 = (targetWorld.enemies || []).find(item => item.alive && item.faction === 'enemy2' && !item.neutral);
    assert.ok(e1 && e2, '两敌营都应有可交战单位');
    for (const enemy of targetWorld.enemies || []) {
        if (enemy !== e1 && enemy !== e2) {
            enemy.alive = false;
            enemy.x = -4000;
            enemy.y = -4000;
        }
    }
    const cx = Math.round((targetWorld.map.width || 2400) / 2);
    const cy = Math.round((targetWorld.map.height || 1800) / 2);
    e1.x = cx; e1.y = cy; e1.role = 'assault'; e1.cooldown = 0;
    e2.x = cx + 24; e2.y = cy; e2.role = 'assault'; e2.cooldown = 0;
    return { e1, e2 };
}

const fightWorld = createRandomBattleWorld(battleConfig, makeP(), { enemies: 2, allies: 0, mapArchetype: 'trio' }, gen.map);
const fighters = isolateCampFight(fightWorld);
const h1 = fighters.e1.health;
const h2 = fighters.e2.health;
assert.ok(h1 > 0 && h2 > 0);
for (let i = 0; i < 120; i++) updateRandomBattle(fightWorld, battleConfig, 0.05);
assert.ok(Number.isFinite(fighters.e1.health) && Number.isFinite(fighters.e2.health), '互殴后 health 必须是有限数');
assert.ok(!Number.isNaN(fighters.e1.hp) && !Number.isNaN(fighters.e2.hp), '敌兵不得被写成 hp=NaN');
assert.equal(fighters.e1.hp, undefined, '敌兵不应被写入友军 hp 字段');
assert.equal(fighters.e2.hp, undefined, '敌兵不应被写入友军 hp 字段');
assert.ok(
    fighters.e1.health < h1 || fighters.e2.health < h2,
    '两敌营近战对打后至少一方应按伤害掉 health',
);
assert.ok(
    !(fighters.e1.alive === false && fighters.e1.health === h1)
    && !(fighters.e2.alive === false && fighters.e2.health === h2),
    '不得出现 health 未掉却被秒死',
);

const allyKeepWorld = createRandomBattleWorld(battleConfig, makeP(), { enemies: 2, allies: 1, mapArchetype: 'trio' },
    generateRandomBattleMap(30303, { enemies: 2, allies: 1, mapArchetype: 'trio' }).map);
allyKeepWorld.structures.filter(item => item.team === 'enemy' && item.kind === 'keep').forEach(item => {
    item.alive = false;
    item.hp = 0;
});
assert.equal(evaluateRandomBattleOutcome(allyKeepWorld), 'victory', '盟友主寨仍在时，敌方主寨全倒且玩家主寨仍在应判末家存活');

pactWorld.diplomacy.pacts = [{ a: 'enemy1', b: 'enemy2', until: 9999 }];
assert.ok(areAllied(pactWorld, 'enemy1', 'enemy2'));
assert.ok(!areHostile(pactWorld, 'enemy1', 'enemy2'), '手动结盟后两敌营不再敌对');
noteDiplomacyDamage(pactWorld, 'enemy1', 'enemy2');
assert.ok(!areAllied(pactWorld, 'enemy1', 'enemy2'));
assert.ok(areHostile(pactWorld, 'enemy1', 'enemy2'), '误伤破盟后应恢复敌对');

const expireWorld = createRandomBattleWorld(battleConfig, makeP(), { enemies: 2, allies: 0, mapArchetype: 'trio' }, gen.map);
expireWorld.elapsed = 10;
expireWorld.diplomacy.pacts = [{ a: 'enemy1', b: 'enemy2', until: 9 }];
expireWorld.diplomacy.timer = 99;
stepRandomDiplomacy(expireWorld, 0.05);
assert.ok(!areAllied(expireWorld, 'enemy1', 'enemy2'));
assert.ok(areHostile(expireWorld, 'enemy1', 'enemy2'), '结盟到期后应恢复敌对');

const destroyGen = generateRandomBattleMap(30303, {
    enemies: 2, allies: 0, mapArchetype: 'trio', victoryRule: DEFAULT_DESTROY_VICTORY,
});
assert.equal(destroyGen.mapMeta.victoryRule, DEFAULT_DESTROY_VICTORY);
assert.equal(destroyGen.mapMeta.diplomacyFfa, false);
const destroyWorld = createRandomBattleWorld(battleConfig, makeP(), {
    enemies: 2, allies: 0, mapArchetype: 'trio', victoryRule: DEFAULT_DESTROY_VICTORY,
}, destroyGen.map);
assert.equal(shouldUseTrioDiplomacy(destroyWorld), false);
assert.ok(!destroyWorld.diplomacy || !destroyWorld.diplomacy.enabled, '三方图大厅改拆光敌寨后外交不启用');

const defaultWorld = createRandomBattleWorld(battleConfig, makeP(), {
    enemies: 2, allies: 0, mapArchetype: 'trio', victoryRule: 'map-default',
}, gen.map);
assert.equal(gen.mapMeta.diplomacyFfa, true);
assert.ok(shouldUseTrioDiplomacy(defaultWorld));
assert.ok(defaultWorld.diplomacy && defaultWorld.diplomacy.enabled, '三方图 map-default 应启用外交');

const oneCampGen = generateRandomBattleMap(30303, { enemies: 1, allies: 0, mapArchetype: 'trio' });
assert.equal(oneCampGen.mapMeta.victoryRule, DEFAULT_DESTROY_VICTORY, '敌营不足 2 时 last-standing 应回退 destroy-all');
assert.equal(oneCampGen.mapMeta.diplomacyFfa, false);
const oneCampWorld = createRandomBattleWorld(battleConfig, makeP(), {
    enemies: 1, allies: 0, mapArchetype: 'trio',
}, oneCampGen.map);
assert.equal(oneCampWorld.objective.type, DEFAULT_DESTROY_VICTORY);
assert.equal(shouldUseTrioDiplomacy(oneCampWorld), false);
assert.ok(!oneCampWorld.diplomacy || !oneCampWorld.diplomacy.enabled);
const oneKeep = oneCampWorld.structures.find(item => item.id === 'enemy1-keep');
assert.ok(oneKeep);
oneKeep.alive = false;
oneKeep.hp = 0;
assert.equal(evaluateRandomBattleOutcome(oneCampWorld), '', '回退后只拆主寨、其余敌建筑还在，不能按末家存活获胜');

const lobbyLastOne = generateRandomBattleMap(30303, {
    enemies: 1, allies: 0, mapArchetype: 'standard', victoryRule: LAST_STANDING_VICTORY,
});
assert.equal(lobbyLastOne.mapMeta.victoryRule, DEFAULT_DESTROY_VICTORY);
assert.equal(lobbyLastOne.mapMeta.diplomacyFfa, false);

const threeGen = generateRandomBattleMap(30303, { enemies: 3, allies: 0, mapArchetype: 'trio' });
const threeWorld = createRandomBattleWorld(battleConfig, makeP(), {
    enemies: 3, allies: 0, mapArchetype: 'trio',
}, threeGen.map);
assert.ok(threeWorld.diplomacy && threeWorld.diplomacy.enabled);
assert.ok(Number.isFinite(threeWorld.diplomacy.relation[pairKey('enemy1', 'enemy2')]));
assert.ok(Number.isFinite(threeWorld.diplomacy.relation[pairKey('enemy1', 'enemy3')]));
assert.ok(Number.isFinite(threeWorld.diplomacy.relation[pairKey('enemy2', 'enemy3')]), '三敌营应两两建立关系');
threeWorld.diplomacy.pacts = [
    { a: 'enemy1', b: 'enemy3', until: 9999 },
    { a: 'enemy2', b: 'enemy3', until: 9999 },
];
assert.ok(areAllied(threeWorld, 'enemy1', 'enemy3'));
assert.ok(areAllied(threeWorld, 'enemy2', 'enemy3'));
assert.ok(!areHostile(threeWorld, 'enemy1', 'enemy3'));

const medicWorld = createRandomBattleWorld(battleConfig, makeP(), { enemies: 2, allies: 0, mapArchetype: 'trio' }, gen.map);
const medic = (medicWorld.enemies || []).find(item => item.alive && item.faction === 'enemy1' && !item.neutral);
const hostilePatient = (medicWorld.enemies || []).find(item => item.alive && item.faction === 'enemy2' && !item.neutral);
assert.ok(medic && hostilePatient);
medic.heal = { radius: 200, amount: 12, interval: 1.5 };
medic.healTimer = 0;
medic.x = 900; medic.y = 900;
hostilePatient.x = 910; hostilePatient.y = 900;
hostilePatient.health = Math.max(1, hostilePatient.maxHealth * 0.3);
const hostileHp = hostilePatient.health;
healNearby(medicWorld, medic, 0.1, { side: 'enemy' });
assert.equal(hostilePatient.health, hostileHp, '三方开战时医疗兵不应治疗敌对的另一敌营');

const standardGen = generateRandomBattleMap(30303, { enemies: 2, allies: 0, mapArchetype: 'standard' });
const standardWorld = createRandomBattleWorld(battleConfig, makeP(), {
    enemies: 2, allies: 0, mapArchetype: 'standard',
}, standardGen.map);
assert.equal(shouldUseTrioDiplomacy(standardWorld), false);
const standardFight = isolateCampFight(standardWorld);
const stdH1 = standardFight.e1.health;
const stdH2 = standardFight.e2.health;
for (let i = 0; i < 80; i++) updateRandomBattle(standardWorld, battleConfig, 0.05);
assert.equal(standardFight.e1.health, stdH1, '非三方图敌兵仍不打另一敌营');
assert.equal(standardFight.e2.health, stdH2, '非三方图敌兵仍不打另一敌营');

console.log('self-test-v1-trio-diplomacy: ok');