// @ts-check
/**
 * Native-browser test module. No DOM, network, clock or test-runner dependency.
 * import {runExpeditionTests} from './tests/expedition-tests.js';
 * runExpeditionTests(); // throws an Error with .report if any case fails
 * Optional {catalog}: pass parsed public/data/rooms.json to verify its exact mirror.
 * Tests own all states; two marked fixture edits isolate unreachable edge stats
 * without needing debug APIs in the production module.
 */
import {
  ROOM_CATALOG, ROOM_EVENTS, MERCHANTS, TRAPS, CHESTS, TICK_RATE,
  hash32, seededRandom, emptyReward, makeGraph, createExpedition,
  getNodeChoices, chooseNode, stepRoom, roomCommand, beginReturn, completeWave,
} from '../src/systems/expedition/index.js';

function assert(condition, message = 'assertion failed') { if (!condition) throw new Error(message); }
function equal(a, b, message = 'values differ') { assert(JSON.stringify(a) === JSON.stringify(b), message); }
function clone(value) { return JSON.parse(JSON.stringify(value)); }
function rejectedUnchanged(exp, act, error) {
  const before = JSON.stringify(exp);
  const result = act();
  assert(!result.ok && result.error === error, 'expected rejection ' + error + ', got ' + result.error);
  assert(JSON.stringify(exp) === before, 'rejection mutated state');
}
const STRONG = {maxHp:10000, damage:1000, armor:100};
const AVAILABLE = {metal:1000, wood:1000, herb:1000, crystal:1000};

function enterType(type, hero = STRONG, predicate = () => true) {
  for (let seed = 0; seed < 20000; seed++) {
    const exp = createExpedition(seed, hero);
    const node = getNodeChoices(exp)[0];
    if (node.type !== type) continue;
    assert(chooseNode(exp, node.id, 1).ok);
    if (predicate(exp.room, exp)) return exp;
  }
  throw new Error('no deterministic fixture for ' + type);
}
function resolveRoom(exp, command = {}) {
  if (exp.room.type === 'battle' || exp.room.type === 'shortcut') stepRoom(exp, 36000);
  else assert(roomCommand(exp, {type:'option', index:0, availableMaterials:AVAILABLE, availableShards:10, ...command}).ok);
  assert(exp.stage === 'awaitWave', 'room did not resolve');
}
function finishNext(exp) {
  const node = getNodeChoices(exp).find(n => n.type !== 'shortcut');
  assert(node && chooseNode(exp, node.id, 1).ok);
  resolveRoom(exp);
  const result = completeWave(exp, true, exp.sliceToken);
  assert(result.ok);
  return result;
}
function replay(seed, chunks) {
  const exp = createExpedition(seed, {maxHp:1000, damage:12});
  chooseNode(exp, getNodeChoices(exp)[0].id, 2);
  assert(exp.room.type === 'battle');
  const events = [];
  for (const count of chunks) events.push(...stepRoom(exp, count));
  return {exp, events};
}

/** @param {{catalog?:any}} [options] @returns {{ok:boolean,passed:number,total:number,results:any[]}} */
export function runExpeditionTests(options = {}) {
  const results = [];
  function test(name, fn) {
    try { fn(); results.push({name, ok:true}); }
    catch (error) { results.push({name, ok:false, error:String(error && error.message || error)}); }
  }
  test('catalog counts, weights, assets and immutable exports', () => {
    equal([ROOM_EVENTS.length,CHESTS.length,MERCHANTS.length,TRAPS.length], [18,5,5,6]);
    equal(ROOM_CATALOG.weights, {battle:40,event:25,chest:15,merchant:10,trap:10});
    assert(TICK_RATE === 60 && Object.isFrozen(ROOM_EVENTS) && Object.isFrozen(ROOM_EVENTS[0].reward));
    const ids = [...ROOM_EVENTS,...CHESTS,...MERCHANTS,...TRAPS].map(c => c.id);
    assert(new Set(ids).size === 34);
    equal(Object.values(ROOM_CATALOG.assets), ['node_battle','node_event','node_chest','node_merchant','node_trap','node_shortcut']);
    if (options.catalog) equal(options.catalog, ROOM_CATALOG, 'rooms.json drift');
  });
  test('known hash vectors and typed keyed seed isolation', () => {
    assert(hash32('') === 2166136261 && hash32('a') === 3826002220 && hash32('hello') === 1335831723);
    assert(seededRandom(7,'a') === seededRandom(7,'a'));
    assert(seededRandom(7,'a') !== seededRandom('7','a'));
    assert(seededRandom('x','a|b','c') !== seededRandom('x','a','b|c'));
    assert(seededRandom(1,'x') >= 0 && seededRandom(1,'x') < 1);
    let threw = false; try { makeGraph({}); } catch (error) { threw = true; } assert(threw);
  });
  test('graph routes 3-5, binary forks merge, one shortcut saving 1-2', () => {
    for (let seed = 0; seed < 500; seed++) {
      const graph = makeGraph(seed);
      const length = graph.columns.length;
      assert(length >= 3 && length <= 5 && graph.cursor === 0);
      equal(graph.columns.slice(0,4).map(c => c.length), [1,2,2,1]);
      for (let i = 0; i < length - 1; i++) for (const node of graph.columns[i])
        equal(node.next, graph.columns[i + 1].map(n => n.id));
      for (const cursor of graph.shortcut.fromColumns) {
        const shortened = cursor + 1;
        assert(shortened >= 3 && shortened <= 5);
        assert(length - shortened >= 1 && length - shortened <= 2);
      }
      assert(graph.shortcut.to === graph.columns[length - 1][0].id);
      assert(!('contentId' in graph.columns[0][0]) && !('reward' in graph.columns[0][0]));
      equal(graph, makeGraph(seed));
    }
  });
  test('initial hero is detached and defaults/cooldown clamps hold', () => {
    const hero = {hp:50,maxHp:90,damage:20};
    const exp = createExpedition('snapshot', hero);
    equal([exp.stage,exp.sliceSeq,exp.completedWaves,exp.defeated], ['map',0,0,false]);
    equal(exp.pending, emptyReward());
    exp.hero.hp = 1; assert(hero.hp === 50);
    assert(createExpedition(0,{skillCooldown:1}).hero.skillCooldownTicks === 360);
    assert(createExpedition(0,{skillCooldown:20}).hero.skillCooldownTicks === 600);
    assert(createExpedition(0,{hp:0}).defeated);
    assert(createExpedition(0,{hp:140}).hero.maxHp === 140);
    assert(createExpedition(0,{hp:85,roomCooldown:6,skillCooldown:30}).hero.skillCooldownTicks === 360);
    assert(createExpedition(0,{hp:100,roomCooldown:8,skillCooldown:35}).hero.skillCooldownTicks === 480);
  });
  test('out-of-column, early shortcut, invalid depth all reject without changes', () => {
    const exp = createExpedition(8);
    rejectedUnchanged(exp, () => chooseNode(exp, exp.graph.columns[1][0].id, 1), 'INVALID_NODE');
    rejectedUnchanged(exp, () => chooseNode(exp, 'shortcut', 1), 'INVALID_NODE');
    rejectedUnchanged(exp, () => chooseNode(exp, exp.graph.columns[0][0].id, 0), 'INVALID_DEPTH');
    assert(chooseNode(exp, exp.graph.columns[0][0].id, 2).ok);
    assert(exp.stage === 'room' && exp.room.sliceToken === exp.sliceToken && exp.sliceSeq === 1);
    rejectedUnchanged(exp, () => chooseNode(exp, exp.room.id, 1), 'INVALID_STAGE');
  });
  test('choice queries are detached and stale siblings disappear after settlement', () => {
    const exp = createExpedition(22, STRONG);
    getNodeChoices(exp)[0].name = 'tampered'; assert(getNodeChoices(exp)[0].name !== 'tampered');
    finishNext(exp);
    const choices = getNodeChoices(exp);
    const staleSibling = choices[1].id;
    assert(chooseNode(exp, choices[0].id, 1).ok); resolveRoom(exp); completeWave(exp,true);
    rejectedUnchanged(exp, () => chooseNode(exp, staleSibling, 1), 'INVALID_NODE');
    assert(getNodeChoices(exp).some(n => n.type === 'shortcut'));
  });
  test('shortcut consumes one unique stronger terminal slice', () => {
    const exp = createExpedition(12, STRONG);
    finishNext(exp); finishNext(exp);
    assert(chooseNode(exp, 'shortcut', 2).ok && exp.room.type === 'shortcut');
    assert(exp.wave.budgetBonusBps === 2500 && exp.pending.blueprints.length === 1 && exp.pending.treasures.length === 2);
    const token = exp.sliceToken;
    resolveRoom(exp);
    const result = completeWave(exp,true,token);
    assert(result.ok && result.finished && exp.graph.shortcutUsed && exp.stage === 'done');
    assert(exp.completedWaves === 3 && exp.graph.completed.length === 3);
    assert(getNodeChoices(exp).length === 0);
    rejectedUnchanged(exp, () => chooseNode(exp,'shortcut',1), 'INVALID_STAGE');
    rejectedUnchanged(exp, () => completeWave(exp,true,token), 'TOKEN_CONSUMED');
  });
  test('every main route settles 4-5 nodes and can then return with empty wave', () => {
    for (let seed = 0; seed < 20; seed++) {
      const exp = createExpedition(seed, STRONG);
      while (exp.stage !== 'done') finishNext(exp);
      assert(exp.completedWaves === exp.graph.columns.length && exp.finished);
      assert(beginReturn(exp).ok && exp.kind === 'return' && exp.stage === 'awaitWave');
      equal(exp.pending, emptyReward());
      const result = completeWave(exp,true);
      assert(result.returned && result.finished);
      equal(result.reward, emptyReward());
      rejectedUnchanged(exp, () => beginReturn(exp), 'INVALID_STAGE');
    }
  });
  test('room movement and hits are real state and tick events', () => {
    const exp = enterType('battle',{maxHp:2000,damage:9});
    const heroX = exp.hero.roomX, enemyX = exp.room.enemies[0].x;
    const events = stepRoom(exp, 600);
    assert(exp.hero.roomX !== heroX && exp.room.enemies[0].x !== enemyX);
    assert(exp.hero.roomX === exp.room.roomX && exp.hero.roomY === exp.room.roomY);
    assert(events.some(e => e.type === 'enemyHit' && e.source === 'attack'));
    assert(events.every(e => Number.isInteger(e.tick) && e.sliceToken === exp.sliceToken));
    assert(exp.room.enemies.every(e => e.hp >= 0 && e.hp <= e.maxHp));
  });
  test('skill cooldown decreases by ticks, cannot spam, ready exactly at zero', () => {
    const exp = enterType('battle',{maxHp:10000,damage:1,skillCooldown:6});
    const first = roomCommand(exp,{type:'skill'});
    assert(first.ok && first.events.some(e => e.source === 'skill'));
    assert(exp.room.skillCdTicks === 360 && exp.room.skillCd === 6);
    rejectedUnchanged(exp, () => roomCommand(exp,{type:'skill'}), 'SKILL_COOLDOWN');
    stepRoom(exp,359); assert(exp.room.skillCdTicks === 1);
    rejectedUnchanged(exp, () => roomCommand(exp,{type:'skill'}), 'SKILL_COOLDOWN');
    stepRoom(exp,1); assert(exp.room.skillCdTicks === 0);
    assert(roomCommand(exp,{type:'skill'}).ok);
  });
  test('30/60/120 render partitions produce identical state and event sequence', () => {
    const fixture = enterType('battle'); const seed = fixture.seed;
    const a = replay(seed, Array(300).fill(2));
    const b = replay(seed, Array(600).fill(1));
    const c = replay(seed, [].concat(...Array(600).fill([0,1])));
    equal(a,b); equal(b,c);
  });
  test('ticks validation, zero ticks and decisions never advance time', () => {
    const exp = createExpedition(9);
    const before = clone(exp); equal(stepRoom(exp,600), []); equal(exp,before);
    for (const ticks of [-1,0.5,NaN,Infinity,36001]) {
      let threw = false; try { stepRoom(exp,ticks); } catch (error) { threw = true; } assert(threw);
    }
    const battle = enterType('battle'); const room = clone(battle);
    equal(stepRoom(battle,0), []); equal(battle,room);
  });
  test('combat stops once; enemies do not die twice; pending gated by wave', () => {
    const exp = enterType('battle'); const planned = clone(exp.pending);
    rejectedUnchanged(exp, () => completeWave(exp,true), 'INVALID_STAGE');
    const events = stepRoom(exp,36000);
    assert(exp.stage === 'awaitWave' && exp.pending.treasures.length > 0);
    const deaths = events.filter(e => e.type === 'enemyDefeated').map(e => e.enemyId);
    assert(deaths.length === new Set(deaths).size && deaths.length === exp.room.enemies.length);
    const before = clone(exp); equal(stepRoom(exp,36000), []); equal(exp,before);
    rejectedUnchanged(exp, () => roomCommand(exp,{type:'skill'}), 'INVALID_STAGE');
    const result = completeWave(exp,true);
    equal(result.reward,planned); equal(exp.pending,emptyReward());
    result.reward.materials.metal = 9999; assert(exp.pending.materials.metal !== 9999);
  });
  test('all noncombat content has 2-3 options and paid skips; no DOM needed', () => {
    const seen = new Set();
    for (let seed = 0; seed < 10000 && seen.size < 22; seed++) {
      const exp = createExpedition(seed,STRONG);
      chooseNode(exp,getNodeChoices(exp)[0].id,1);
      if (exp.room.type === 'battle') continue;
      const room = exp.room;
      seen.add(room.contentId);
      assert(room.options.length >= 2 && room.options.length <= 3 && room.options.some(o => o.skip && Object.keys(o.cost).length));
      const before = clone(exp); equal(stepRoom(exp,600),[]); equal(exp,before);
      rejectedUnchanged(exp, () => roomCommand(exp,{type:'skill'}), 'NOT_BATTLE');
    }
    assert(seen.size === 22, 'did not exercise full content catalog');
  });
  test('material payments require available basket and do not mutate it', () => {
    const exp = enterType('merchant');
    rejectedUnchanged(exp, () => roomCommand(exp,{type:'option',index:0}), 'MATERIALS_REQUIRED');
    rejectedUnchanged(exp, () => roomCommand(exp,{type:'option',index:0,availableMaterials:{}}), 'INSUFFICIENT_MATERIALS');
    rejectedUnchanged(exp, () => roomCommand(exp,{type:'option',index:0,availableMaterials:{metal:-1}}), 'INVALID_AVAILABLE_RESOURCES');
    const materials = clone(AVAILABLE), before = clone(materials);
    const result = roomCommand(exp,{type:'option',index:0,availableMaterials:materials});
    assert(result.ok && Object.keys(result.cost.materials).length > 0 && result.paymentToken === exp.sliceToken + ':option');
    equal(materials,before);
    rejectedUnchanged(exp, () => roomCommand(exp,{type:'option',index:0,availableMaterials:materials}), 'INVALID_STAGE');
    assert(exp.stage === 'awaitWave');
  });
  test('options, index zero, stale queued token and invalid commands', () => {
    const exp = enterType('event');
    rejectedUnchanged(exp, () => roomCommand(exp,null), 'INVALID_COMMAND');
    rejectedUnchanged(exp, () => roomCommand(exp,{type:'option',index:-1}), 'INVALID_OPTION');
    rejectedUnchanged(exp, () => roomCommand(exp,{type:'option',index:99}), 'INVALID_OPTION');
    rejectedUnchanged(exp, () => roomCommand(exp,{type:'option',index:0,sliceToken:'old'}), 'STALE_TOKEN');
    assert(roomCommand(exp,{type:'option',optionId:'skip_hp'}).ok);
    assert(exp.hero.hp === STRONG.maxHp - 5 && exp.stage === 'awaitWave');
    equal(exp.pending,emptyReward());
  });
  test('paid material skip returns cost and no reward but requires same wave', () => {
    const exp = enterType('chest');
    const result = roomCommand(exp,{type:'option',optionId:'skip',availableMaterials:{metal:5}});
    assert(result.ok && result.cost.materials.metal === 5);
    equal(exp.pending,emptyReward()); assert(exp.stage === 'awaitWave');
    assert(completeWave(exp,true).ok && exp.completedWaves === 1);
  });
  test('encounter uses deterministic 65% gate and real shard or material prices', () => {
    const exp = enterType('event',STRONG,r => r.contentId === 'event_encounter' && r.encounterAvailable);
    rejectedUnchanged(exp, () => roomCommand(exp,{type:'option',optionId:'recruit_shards'}), 'SHARDS_REQUIRED');
    rejectedUnchanged(exp, () => roomCommand(exp,{type:'option',optionId:'recruit_shards',availableShards:2}), 'INSUFFICIENT_SHARDS');
    const result = roomCommand(exp,{type:'option',optionId:'recruit_shards',availableShards:3});
    assert(result.ok && result.cost.shards === 3 && exp.pending.tokens[0].type === 'recruit');
    const other = enterType('event',STRONG,r => r.contentId === 'event_encounter' && r.encounterAvailable);
    const paid = roomCommand(other,{type:'option',index:0,availableMaterials:{metal:120,wood:80}});
    equal(paid.cost.materials,{metal:120,wood:80});
    assert(paid.ok && Object.values(paid.cost.materials).reduce((a,b) => a+b,0) === 200);
    const absent = enterType('event',STRONG,r => r.contentId === 'event_encounter' && !r.encounterAvailable);
    assert(absent.room.options[0].id === 'accept');
  });
  test('trap alarm modifies same token budget only, never starts extra wave', () => {
    const exp = enterType('trap',STRONG,r => r.contentId === 'trap_alarm');
    const token = exp.sliceToken;
    assert(roomCommand(exp,{type:'option',index:0}).ok);
    assert(exp.sliceToken === token && exp.sliceSeq === 1 && exp.wave.budgetBonusBps === 3500);
    assert(exp.completedWaves === 0 && exp.stage === 'awaitWave');
    assert(completeWave(exp,true,token).ok && exp.completedWaves === 1);
    rejectedUnchanged(exp, () => completeWave(exp,true,token), 'TOKEN_CONSUMED');
  });
  test('delay stays room metadata; never adds defense waves', () => {
    const exp = enterType('trap',STRONG,r => r.contentId === 'trap_delay');
    assert(roomCommand(exp,{type:'option',index:0}).ok);
    assert(exp.wave.roomDelayTicks === 180 && exp.room.elapsedTicks === 180 && exp.sliceSeq === 1);
    assert(exp.wave.budgetBonusBps === 0);
    assert(completeWave(exp,true).ok && exp.completedWaves === 1);
  });
  test('treasure-loss trap touches current pending only', () => {
    const exp = enterType('trap',STRONG,r => r.contentId === 'trap_loss');
    const secured = {treasures:['item_treasure_06'], materials:{metal:101}};
    const before = clone(secured);
    assert(roomCommand(exp,{type:'option',index:0}).ok);
    equal(exp.pending.treasures,[]); equal(secured,before);
  });
  test('hero defeat retains floor half pending and emits injury for next two runs once', () => {
    const exp = enterType('battle',{hp:1,maxHp:1,damage:1,moveSpeedMilli:1,attackIntervalTicks:10000});
    const full = clone(exp.pending);
    const events = stepRoom(exp,36000);
    assert(exp.defeated && exp.hero.hp === 0 && exp.stage === 'awaitWave');
    assert(events.filter(e => e.type === 'heroDefeated').length === 1);
    for (const id of Object.keys(full.materials)) assert(exp.pending.materials[id] === Math.floor(full.materials[id]/2));
    assert(exp.pending.treasures.length === Math.floor(full.treasures.length/2));
    const retained = clone(exp.pending);
    const result = completeWave(exp,true);
    equal(result.reward,retained);
    assert(result.injury.runs === 2 && result.injury.auraLevelPenalty === 1 && result.injury.repairEfficiencyBps === 5000);
    assert(getNodeChoices(exp).length === 0);
    rejectedUnchanged(exp, () => chooseNode(exp,'anything',1), 'HERO_DEFEATED');
    assert(beginReturn(exp).ok);
    const returned = completeWave(exp,true);
    assert(returned.returned && returned.injury === null);
    equal(returned.reward,emptyReward());
  });
  test('odd quantities and each reward-array kind floor independently on injury', () => {
    const exp = enterType('event',{hp:1,maxHp:1},r => r.contentId === 'event_shrine');
    // Fixture-only catalog payload isolates odd-quantity rounding for all categories.
    exp.room.options[0].reward = {materials:{metal:5,wood:3},treasures:['a','b','c'],blueprints:['x','y','z'],shards:3,tokens:[{id:'1'},{id:'2'},{id:'3'}]};
    assert(roomCommand(exp,{type:'option',index:0}).ok);
    equal(exp.pending,{materials:{metal:2,wood:1},treasures:['a'],blueprints:['x'],shards:1,tokens:[{id:'1'}]});
    assert(exp.defeated && exp.injury.runs === 2);
  });
  test('HP-paid skip is an exit even with one HP, with injury not forced acceptance', () => {
    const exp = enterType('trap',{hp:1,maxHp:1});
    const result = roomCommand(exp,{type:'option',optionId:'skip_hp'});
    assert(result.ok && result.cost.hp === 1 && exp.defeated && exp.stage === 'awaitWave');
    equal(exp.pending,emptyReward());
  });
  test('failed defense never rewards and preserves caller secured loot', () => {
    const exp = enterType('chest');
    const secured = {materials:{metal:101},treasures:['item_treasure_02'],blueprints:['item_blueprint']};
    const before = clone(secured); resolveRoom(exp);
    const result = completeWave(exp,false);
    assert(result.ok && !result.success && result.finished && !result.returned && exp.finishReason === 'defenseFailed');
    equal(result.reward,emptyReward()); equal(exp.pending,emptyReward()); equal(secured,before);
    rejectedUnchanged(exp, () => beginReturn(exp), 'INVALID_STAGE');
  });
  test('injury survives defense failure as separate receipt; no reward even retained half', () => {
    const exp = enterType('event',{hp:1,maxHp:1},r => r.contentId === 'event_crystal');
    assert(roomCommand(exp,{type:'option',index:0}).ok);
    assert(exp.pending.materials.crystal === 7);
    const result = completeWave(exp,false);
    assert(result.injury.runs === 2); equal(result.reward,emptyReward());
  });
  test('stale, duplicate and nonboolean wave callbacks cannot pay or consume a token', () => {
    const exp = createExpedition('receipts',STRONG);
    const first = finishNext(exp); const old = first.sliceToken;
    chooseNode(exp,getNodeChoices(exp)[0].id,1); resolveRoom(exp);
    rejectedUnchanged(exp, () => completeWave(exp,true,old), 'STALE_TOKEN');
    rejectedUnchanged(exp, () => completeWave(exp,'true'), 'INVALID_WAVE_RESULT');
    const second = completeWave(exp,true,exp.sliceToken);
    assert(second.ok && second.sliceToken !== old && exp.completedWaves === 2);
    rejectedUnchanged(exp, () => completeWave(exp,false,second.sliceToken), 'TOKEN_CONSUMED');
    equal(completeWave(null,true).error,'STALE_TOKEN');
  });
  test('return slice is unique empty and cannot interrupt a room or unresolved wave', () => {
    const exp = createExpedition(42,STRONG);
    const fresh = clone(exp);
    chooseNode(exp,getNodeChoices(exp)[0].id,1);
    rejectedUnchanged(exp, () => beginReturn(exp), 'INVALID_STAGE');
    resolveRoom(exp);
    rejectedUnchanged(exp, () => beginReturn(exp), 'INVALID_STAGE');
    const nodeReceipt = completeWave(exp,true);
    const result = beginReturn(exp);
    assert(result.ok && exp.sliceToken !== nodeReceipt.sliceToken && exp.kind === 'return');
    equal(exp.pending,emptyReward());
    assert(completeWave(exp,true).returned);
    // Returning immediately from map is also one empty wave, not a free restore.
    assert(beginReturn(fresh).ok && fresh.stage === 'awaitWave' && fresh.sliceSeq === 1);
    assert(completeWave(fresh,true).returned && fresh.completedWaves === 1);
  });
  test('blueprints use seeded business IDs, picture stays item_blueprint, never permanent unlock', () => {
    const exp = enterType('event',STRONG,r => r.contentId === 'event_archive');
    assert(roomCommand(exp,{type:'option',index:0}).ok);
    const pending = clone(exp.pending.blueprints);
    assert(pending.length === 1 && ROOM_CATALOG.blueprintIds.includes(pending[0]));
    assert(exp.room.blueprintAsset === 'item_blueprint');
    const result = completeWave(exp,true);
    equal(result.reward.blueprints,pending);
    assert(!('profile' in exp) && !('unlocks' in exp));
    const ids = new Set();
    for (let seed = 0; seed < 10000 && ids.size < 3; seed++) {
      const current = createExpedition(seed,STRONG);
      chooseNode(current,getNodeChoices(current)[0].id,1);
      if (current.room.contentId === 'event_archive') ids.add(current.room.options[0].reward.blueprints[0]);
    }
    assert(ids.size === 3, 'all three unlock blueprints must be reachable');
  });
  test('encounters exclude recruited and active heroes; only real second/third IDs', () => {
    const first = enterType('event',STRONG,r => r.contentId === 'event_encounter' && r.encounterAvailable);
    const id = first.room.options[0].reward.tokens[0].heroId;
    assert(['second','third'].includes(id));
    const exp = enterType('event',{...STRONG,id:'mage',recruitedHeroes:[id]},r => r.contentId === 'event_encounter' && r.encounterAvailable);
    const offered = exp.room.options[0].reward.tokens[0].heroId;
    assert(offered !== id && ['second','third'].includes(offered));
    assert(roomCommand(exp,{type:'option',index:1,availableShards:3}).ok);
    assert(!exp.recruitedHeroes.includes(offered));
    assert(completeWave(exp,true).ok && exp.recruitedHeroes.includes(offered));
    const allOwned = enterType('event',{...STRONG,id:'second',recruitedHeroes:['third']},r => r.contentId === 'event_encounter');
    assert(!allOwned.room.encounterAvailable && allOwned.room.options.every(option => !option.id.startsWith('recruit')));
    assert(roomCommand(allOwned,{type:'option',index:0}).ok && allOwned.pending.shards === 1);
  });
  test('cultivation snapshot fields survive and heroYield boosts materials, not item counts', () => {
    const base = enterType('battle');
    const boosted = createExpedition(base.seed,{...STRONG,level:7,asset:'hero_mage',injured:true,heroYield:0.12});
    chooseNode(boosted,getNodeChoices(boosted)[0].id,1);
    for (const id of Object.keys(base.pending.materials))
      assert(boosted.pending.materials[id] === Math.floor(base.pending.materials[id] * 1.12));
    equal(boosted.pending.treasures,base.pending.treasures);
    assert(boosted.hero.level === 7 && boosted.hero.asset === 'hero_mage' && boosted.hero.injured);
    assert(boosted.hero.damage === STRONG.damage, 'injury was applied twice');
  });
  test('chests give low-probability real relic donation credentials, never recruit aliases', () => {
    const exp = enterType('chest',STRONG,r => r.options[0].reward.tokens.length > 0);
    const token = clone(exp.room.options[0].reward.tokens[0]);
    assert(token.type === 'donation' && ROOM_CATALOG.donationRelics.includes(token.relicId) && !token.heroId);
    assert(roomCommand(exp,{type:'option',index:0}).ok);
    const result = completeWave(exp,true);
    equal(result.reward.tokens,[token]);
    assert(!exp.recruitedHeroes.includes(token.relicId));
  });
  test('same accepted commands replay identically including tokens, rewards and cooldown', () => {
    const a = createExpedition('full replay',STRONG), b = createExpedition('full replay',STRONG);
    const receiptsA = [], receiptsB = [];
    for (let i = 0; i < 3; i++) { receiptsA.push(finishNext(a)); receiptsB.push(finishNext(b)); }
    equal(a,b); equal(receiptsA,receiptsB);
    assert(new Set(receiptsA.map(r => r.sliceToken)).size === 3);
  });
  const report = {ok:results.every(result => result.ok),passed:results.filter(result => result.ok).length,total:results.length,results};
  if (!report.ok) {
    const error = new Error('Expedition tests: ' + report.passed + '/' + report.total + '\n' +
      results.filter(result => !result.ok).map(result => result.name + ': ' + result.error).join('\n'));
    Object.assign(error,{report});
    throw error;
  }
  return report;
}
