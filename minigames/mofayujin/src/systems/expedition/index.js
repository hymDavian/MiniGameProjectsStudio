// @ts-check
/**
 * Pure, mutable expedition slice; no I/O, rendering, defense or permanent inventory.
 * Callers own this state and must not edit graph/room/token bookkeeping themselves.
 * Time is integer 60 Hz ticks; world coordinates use a 960 x 540 room.
 *
 * Lifecycle: map/nodeChoice -> room -> awaitWave -> nodeChoice/done.
 * Only completeWave(true) issues a reward delta; it never applies that delta.
 * Blueprints/recruit tokens remain provisional until the MAIN RUN extracts safely.
 * Token uniqueness is per expedition, deterministic across replays. The caller must
 * scope receipts by its runId (or include its expedition ordinal in the seed).
 *
 * Data is mirrored in public/data/rooms.json for tooling. Embedded immutable data
 * keeps this synchronous native-browser ESM independently importable without a
 * JSON loader or future configuration module. Tests verify the mirror when passed.
 * The single-file size is intentional: the task permits only this module file.
 */

/** @param {any} value @returns {any} */
function deepFreeze(value) {
  if (value && typeof value === 'object') {
    Object.keys(value).forEach(key => deepFreeze(value[key]));
    Object.freeze(value);
  }
  return value;
}

export const ROOM_CATALOG = deepFreeze({"schema":"expedition-rooms/v1","algorithm":"expedition-v1","tickRate":60,"blueprintIds":["书库遗志","温室秘卷","裂隙航图"],"blueprintAsset":"item_blueprint","weights":{"battle":40,"event":25,"chest":15,"merchant":10,"trap":10},"events":[{"id":"event_supply","name":"遗落补给","reward":{"materials":{"metal":18,"wood":12}}},{"id":"event_spring","name":"净化泉水","heal":24,"reward":{"materials":{"herb":8}}},{"id":"event_archive","name":"残存档案","reward":{"blueprints":["书库遗志"]},"blueprintPool":["书库遗志","温室秘卷","裂隙航图"],"blueprintAsset":"item_blueprint"},{"id":"event_shrine","name":"无名神龛","damage":12,"reward":{"treasures":["item_treasure_01"]}},{"id":"event_scavenger","name":"拾荒者求援","cost":{"materials":{"wood":15}},"reward":{"materials":{"metal":30}}},{"id":"event_herbalist","name":"迷途药师","cost":{"materials":{"metal":12}},"heal":35,"reward":{"materials":{"herb":10}}},{"id":"event_crystal","name":"晶簇回声","damage":8,"reward":{"materials":{"crystal":15}}},{"id":"event_forge","name":"废弃锻炉","cost":{"materials":{"metal":20}},"reward":{"treasures":["item_treasure_02"]}},{"id":"event_fragment","name":"英雄遗痕","reward":{"shards":1}},{"id":"event_caravan","name":"受困商队","damage":10,"reward":{"materials":{"wood":20,"herb":10}}},{"id":"event_observatory","name":"坍塌观测台","delayTicks":120,"reward":{"treasures":["item_treasure_03"]}},{"id":"event_encounter","name":"英雄邂逅","encounterChance":65,"materialPrice":200,"shardPrice":3},{"id":"event_bell","name":"残钟鸣响","heal":18,"reward":{"materials":{"herb":10,"crystal":6}}},{"id":"event_mossy","name":"苔蚀石台","cost":{"materials":{"wood":12}},"reward":{"materials":{"metal":22}}},{"id":"event_chime","name":"风蚀铃铎","damage":6,"reward":{"materials":{"crystal":12}}},{"id":"event_grove","name":"野薮丛","cost":{"materials":{"metal":10}},"heal":20,"reward":{"materials":{"herb":12}}},{"id":"event_cache","name":"封存藏匣","damage":10,"reward":{"treasures":["item_treasure_02"]}},{"id":"event_map","name":"残损海图","reward":{"blueprints":["书库遗志"]},"blueprintPool":["书库遗志","温室秘卷","裂隙航图"],"blueprintAsset":"item_blueprint"}],"chests":[{"id":"chest_common","name":"普通宝箱","weight":60,"slots":1,"reward":{"materials":{"metal":12},"treasures":["item_treasure_01"]}},{"id":"chest_fine","name":"精良宝箱","weight":30,"slots":1,"reward":{"treasures":["item_treasure_03"],"shards":1}},{"id":"chest_ancient","name":"远古宝箱","weight":10,"slots":2,"reward":{"treasures":["item_treasure_06"],"blueprints":["书库遗志"]},"blueprintPool":["书库遗志","温室秘卷","裂隙航图"],"blueprintAsset":"item_blueprint"},{"id":"chest_herbal","name":"苔香宝箱","weight":20,"slots":1,"reward":{"materials":{"herb":14},"shards":1}},{"id":"chest_rune","name":"符文宝箱","weight":8,"slots":2,"reward":{"treasures":["item_treasure_05"],"materials":{"crystal":12}}}],"merchants":[{"id":"merchant_treasure","name":"宝物贩子","cost":{"materials":{"metal":60}},"reward":{"treasures":["item_treasure_04"]}},{"id":"merchant_blueprint","name":"图纸抄写员","cost":{"materials":{"wood":40,"crystal":10}},"reward":{"blueprints":["书库遗志"]},"blueprintPool":["书库遗志","温室秘卷","裂隙航图"],"blueprintAsset":"item_blueprint"},{"id":"merchant_shard","name":"碎片行商","cost":{"materials":{"herb":30}},"reward":{"shards":1}},{"id":"merchant_herb","name":"草药婆婆","cost":{"materials":{"herb":24}},"reward":{"materials":{"metal":26}}},{"id":"merchant_crystal","name":"晶簇商贩","cost":{"materials":{"crystal":12}},"reward":{"materials":{"wood":24,"herb":10}}}],"traps":[{"id":"trap_spikes","name":"隐蔽尖刺","damage":18,"reward":{"materials":{"metal":16}}},{"id":"trap_delay","name":"迷失回廊","delayTicks":180,"reward":{"materials":{"wood":18}}},{"id":"trap_loss","name":"贪婪机关","loseTreasure":true,"reward":{"treasures":["item_treasure_05"],"materials":{"metal":14}}},{"id":"trap_alarm","name":"惊动魔群","waveBudgetBps":3500,"reward":{"materials":{"crystal":18}}},{"id":"trap_vine","name":"缠足藤蔓","damage":14,"reward":{"materials":{"wood":16}}},{"id":"trap_drain","name":"抽能裂隙","delayTicks":150,"reward":{"materials":{"crystal":14}}}],"skipCost":{"materials":{"metal":5}},"treasureSlots":{"item_treasure_01":1,"item_treasure_02":1,"item_treasure_03":1,"item_treasure_04":2,"item_treasure_05":2,"item_treasure_06":2},"assets":{"battle":"node_battle","event":"node_event","chest":"node_chest","merchant":"node_merchant","trap":"node_trap","shortcut":"node_shortcut"},"donationRelics":["ember_crown","long_clock","citadel_core","phoenix_ember"],"donationChanceBps":1200});

export const ROOM_EVENTS = ROOM_CATALOG.events;
export const MERCHANTS = ROOM_CATALOG.merchants;
export const TRAPS = ROOM_CATALOG.traps;
export const CHESTS = ROOM_CATALOG.chests;
export const TICK_RATE = 60;
const TYPE_NAMES = {battle:'战斗', event:'事件', chest:'宝箱', merchant:'商人', trap:'陷阱', shortcut:'捷径'};
const TYPES = ['battle', 'event', 'chest', 'merchant', 'trap'];

/** Fresh reward: treasures are asset IDs, blueprints are BUSINESS IDs, tokens records. */
export function emptyReward() {
  return {materials:{}, treasures:[], blueprints:[], shards:0, tokens:[]};
}
/** @param {any} value @returns {any} */
function copy(value) { return JSON.parse(JSON.stringify(value)); }
/** @param {any} reward @returns {any} */
function rewardCopy(reward = {}) { return Object.assign(emptyReward(), copy(reward)); }
/** @param {any} n @param {number} fallback @returns {number} */
function positive(n, fallback) { return Number.isSafeInteger(n) && n > 0 ? n : fallback; }
/** @param {any} n @param {number} fallback @returns {number} */
function nonnegative(n, fallback = 0) { return Number.isSafeInteger(n) && n >= 0 ? n : fallback; }
/** Only finite numbers/strings are seeds; preserve seed type and delimit all keys. */
function encodeSeed(seed) {
  if (seed === undefined) seed = 0;
  if (typeof seed === 'string') return 's' + seed.length + ':' + seed;
  if (typeof seed === 'number' && Number.isFinite(seed)) return 'n:' + String(seed);
  throw new TypeError('INVALID_SEED');
}
/** FNV-1a over UTF-16 code units, algorithm expedition-v1. @param {string} text */
export function hash32(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}
/** Keyed [0,1) draw. Rejected commands cannot consume a random cursor.
 * @param {string|number} seed @param {...(string|number)} parts */
export function seededRandom(seed, ...parts) {
  return hash32(encodeSeed(seed) + parts.map(p => {
    const text = encodeSeed(p); return '|' + text.length + ':' + text;
  }).join('')) / 4294967296;
}
function drawIndex(seed, key, count) { return Math.floor(seededRandom(seed, key) * count); }
function weighted(seed, key, entries, getWeight) {
  const total = entries.reduce((n, item) => n + getWeight(item), 0);
  let roll = Math.floor(seededRandom(seed, key) * total);
  for (const item of entries) { roll -= getWeight(item); if (roll < 0) return item; }
  return entries[entries.length - 1];
}

/**
 * Main routes have 4-5 settleable nodes: start, two binary branches, merge,
 * optional final. Shortcut replaces the remaining tail with one stronger final
 * room. Offered after 2 nodes (and after 3 on a 5-column map), so every route
 * has 3-5 settleable nodes and saves exactly 1-2 nodes. No reward/content reveal.
 * @param {string|number} seed
 */
export function makeGraph(seed = 0) {
  encodeSeed(seed);
  const count = 4 + drawIndex(seed, 'graph:length', 2);
  const columns = Array.from({length:count}, (_, column) =>
    Array.from({length:column === 1 || column === 2 ? 2 : 1}, (_, branch) => {
      const id = 'node_' + column + '_' + branch;
      const type = weighted(seed, 'graph:' + id, TYPES, t => ROOM_CATALOG.weights[t]);
      return {id, type, name:TYPE_NAMES[type], asset:ROOM_CATALOG.assets[type], column, branch, next:[]};
    }));
  for (let i = 0; i < columns.length - 1; i++) {
    for (const node of columns[i]) node.next = columns[i + 1].map(next => next.id);
  }
  const shortcut = {id:'shortcut', type:'shortcut', name:'捷径', asset:'node_shortcut',
    column:count - 1, fromColumns:Array.from({length:count - 3}, (_, i) => i + 2),
    to:columns[count - 1][0].id, terminal:true, rewardMultiplierBps:15000};
  return {algorithm:'expedition-v1', columns, shortcut, cursor:0, completed:[], shortcutUsed:false};
}

/**
 * hero is a snapshot, never mutated. Stats are positive integers except hp>=0.
 * Supported: id/name, hp/maxHp, damage (attack alias), armor, attackIntervalTicks,
 * moveSpeedMilli (pixels/tick * 1000), skillMultiplierBps, skillCooldownTicks
 * (or roomCooldown/skillCooldown in seconds). Skill CD is clamped to 360..600 ticks.
 * heroYield is an ADDITIONAL ratio (0.12 = +12%) to material rewards only.
 * name/level/asset/injured are retained for UI; derived hp/damage are not penalized twice.
 * hero.recruitedHeroes?: string[] is the owned-hero snapshot; mage + active hero
 * are always excluded. Secured recruit tokens also exclude that hero later in this
 * expedition. Main settlement must convert an already-owned recruit to 3 shards
 * if ownership changed externally; never treat recruit tokens as relic donations.
 * @param {string|number} seed @param {any} hero
 */
export function createExpedition(seed = 0, hero = {}) {
  const graph = makeGraph(seed);
  const maxHp = positive(hero.maxHp, positive(hero.hp, 120));
  const cooldown = positive(hero.skillCooldownTicks, positive(hero.roomCooldown, positive(hero.skillCooldown, 8)) * 60);
  const snapshot = {id:typeof hero.id === 'string' ? hero.id : 'hero',
    name:typeof hero.name === 'string' ? hero.name : '探索者',
    level:positive(hero.level, 1), asset:typeof hero.asset === 'string' ? hero.asset : null,
    injured:!!hero.injured, heroYield:typeof hero.heroYield === 'number' && Number.isFinite(hero.heroYield)
      ? Math.max(0, Math.min(10, hero.heroYield)) : 0, maxHp,
    hp:Math.min(maxHp, nonnegative(hero.hp, maxHp)), damage:positive(hero.damage, positive(hero.attack, 18)),
    armor:nonnegative(hero.armor), attackIntervalTicks:positive(hero.attackIntervalTicks, 42),
    moveSpeedMilli:positive(hero.moveSpeedMilli, 1800), skillMultiplierBps:positive(hero.skillMultiplierBps, 30000),
    skillCooldownTicks:Math.max(360, Math.min(600, cooldown)), roomX:180, roomY:270};
  const recruitedHeroes = ['mage', snapshot.id, ...(Array.isArray(hero.recruitedHeroes) ? hero.recruitedHeroes : [])]
    .filter((id, index, all) => typeof id === 'string' && all.indexOf(id) === index).sort();
  return {seed, graph, hero:snapshot, recruitedHeroes, stage:'map', room:null, pending:emptyReward(),
    defeated:snapshot.hp === 0, sliceSeq:0, completedWaves:0, successfulWaves:0,
    sliceToken:null, kind:null, wave:null, consumedTokens:[], injury:null, injuryPending:false,
    returned:false, finished:false, finishReason:null};
}

/** Current column only; no stale sibling or future node. @param {any} exp @returns {any[]} */
export function getNodeChoices(exp) {
  if (!exp || exp.defeated || exp.finished || !['map','nodeChoice'].includes(exp.stage)) return [];
  const choices = (exp.graph.columns[exp.graph.cursor] || []).map(node => copy(node));
  if (!exp.graph.shortcutUsed && exp.graph.shortcut.fromColumns.includes(exp.graph.cursor)) {
    choices.push(copy(exp.graph.shortcut));
  }
  return choices;
}
function startSlice(exp, kind, nodeId) {
  exp.sliceSeq += 1;
  exp.kind = kind;
  exp.sliceToken = 'exp:v1:' + encodeSeed(exp.seed) + ':' + exp.sliceSeq + ':' + nodeId;
  exp.pending = emptyReward();
  // Defense reads this request; there is exactly ONE wave per token, never an extraWave flag.
  exp.wave = {sliceToken:exp.sliceToken, kind, budgetBonusBps:0, roomDelayTicks:0};
}
function withHeroYield(reward, extra) {
  const result = rewardCopy(reward);
  for (const id of Object.keys(result.materials)) result.materials[id] = Math.floor(result.materials[id] * (1 + extra));
  return result;
}
function scaledReward(reward, bps) {
  const result = rewardCopy(reward);
  for (const id of Object.keys(result.materials)) result.materials[id] = Math.floor(result.materials[id] * bps / 10000);
  result.shards = Math.floor(result.shards * bps / 10000);
  return result;
}
function standardOptions(content) {
  return [{id:'accept', name:'接受', cost:copy(content.cost || {}), reward:rewardCopy(content.reward),
    damage:content.damage || 0, heal:content.heal || 0, delayTicks:content.delayTicks || 0,
    loseTreasure:!!content.loseTreasure, waveBudgetBps:content.waveBudgetBps || 0},
  {id:'skip', name:'以材料绕过', skip:true, cost:copy(ROOM_CATALOG.skipCost), reward:emptyReward()},
  {id:'skip_hp', name:'负伤绕过', skip:true, cost:{hp:5}, reward:emptyReward()}];
}
function encounterOptions(exp, room) {
  const eligible = ['second','third'].filter(id => !exp.recruitedHeroes.includes(id));
  room.encounterAvailable = eligible.length > 0 && seededRandom(exp.seed, room.nodeId, 'encounter') < 0.65;
  if (!room.encounterAvailable) {
    room.name = eligible.length ? '远去的身影' : '故友赠礼';
    return standardOptions({reward:{shards:1}});
  }
  const token = {id:exp.sliceToken + ':recruit', type:'recruit',
    heroId:eligible[drawIndex(exp.seed, room.nodeId + ':hero', eligible.length)]};
  const reward = rewardCopy({tokens:[token]});
  return [{id:'recruit_materials', name:'以材料招募', cost:{materialTotal:200}, reward:copy(reward)},
    {id:'recruit_shards', name:'以三枚碎片招募', cost:{shards:3}, reward:copy(reward)},
    {id:'skip_hp', name:'负伤绕过', skip:true, cost:{hp:5}, reward:emptyReward()}];
}
function createRoom(exp, node, depth) {
  const battle = node.type === 'battle' || node.type === 'shortcut';
  const room = {id:node.id, nodeId:node.id, type:node.type, name:node.name, asset:node.asset,
    depth, sliceToken:exp.sliceToken, tick:0, elapsedTicks:0, resolved:false, enemies:[],
    width:960, height:540, roomX:180, roomY:270, attackCdTicks:0, skillCdTicks:0, skillCd:0,
    options:[], contentId:null, plannedReward:emptyReward(), optionIndex:null};
  if (battle) {
    const count = 3 + drawIndex(exp.seed, node.id + ':enemies', 3);
    const difficulty = node.type === 'shortcut' ? 12500 : 10000;
    room.enemies = Array.from({length:count}, (_, i) => {
      const maxHp = Math.floor((34 + depth * 9 + exp.graph.cursor * 4) * difficulty / 10000);
      return {id:node.id + ':enemy:' + i, x:650 + i * 45, y:150 + i * 55,
        hp:maxHp, maxHp, damage:5 + depth * 2, attackCdTicks:30 + i * 6,
        attackIntervalTicks:75, moveSpeedMilli:850, range:34};
    });
    room.plannedReward = rewardCopy({materials:{metal:12 + depth * 4, crystal:3 + depth},
      treasures:['item_treasure_0' + (1 + drawIndex(exp.seed, node.id + ':treasure', 6))]});
    if (node.type === 'shortcut') {
      room.plannedReward = scaledReward(room.plannedReward, 15000);
      room.plannedReward.treasures.push('item_treasure_06');
      room.plannedReward.blueprints.push(ROOM_CATALOG.blueprintIds[drawIndex(exp.seed, node.id + ':blueprint', ROOM_CATALOG.blueprintIds.length)]);
      room.blueprintAsset = ROOM_CATALOG.blueprintAsset;
      exp.wave.budgetBonusBps = 2500;
    }
    exp.pending = withHeroYield(room.plannedReward, exp.hero.heroYield);
    exp.hero.roomX = room.roomX;
    exp.hero.roomY = room.roomY;
  } else {
    const entries = {event:ROOM_EVENTS, chest:CHESTS, merchant:MERCHANTS, trap:TRAPS}[node.type];
    const content = weighted(exp.seed, node.id + ':content', entries, item => item.weight || 1);
    room.contentId = content.id;
    room.name = content.name;
    const resolvedContent = copy(content);
    if (resolvedContent.reward && resolvedContent.reward.blueprints) {
      resolvedContent.reward.blueprints = resolvedContent.reward.blueprints.map((id, index) =>
        ROOM_CATALOG.blueprintIds[drawIndex(exp.seed, node.id + ':blueprint:' + index, ROOM_CATALOG.blueprintIds.length)]);
      room.blueprintAsset = ROOM_CATALOG.blueprintAsset;
    }
    if (node.type === 'chest' && seededRandom(exp.seed, node.id, 'donation') * 10000 < ROOM_CATALOG.donationChanceBps) {
      resolvedContent.reward.tokens = [...(resolvedContent.reward.tokens || []),
        {id:exp.sliceToken + ':donation', type:'donation',
          relicId:ROOM_CATALOG.donationRelics[drawIndex(exp.seed, node.id + ':donationRelic', ROOM_CATALOG.donationRelics.length)]}];
    }
    room.options = content.id === 'event_encounter' ? encounterOptions(exp, room) : standardOptions(resolvedContent);
    if (node.type === 'chest') room.slots = content.slots;
  }
  return room;
}

/**
 * depth is MAIN RUN depth >=1 (not column); invalid commands leave state unchanged.
 * @param {any} exp @param {string} nodeId @param {number} depth
 * @returns {{ok:boolean,error?:string,message?:string,exp:any}}
 */
export function chooseNode(exp, nodeId, depth = 1) {
  if (!exp || !['map','nodeChoice'].includes(exp.stage) || exp.finished) return {ok:false, error:'INVALID_STAGE', exp};
  if (exp.defeated) return {ok:false, error:'HERO_DEFEATED', exp};
  if (!Number.isSafeInteger(depth) || depth < 1 || depth > 100) return {ok:false, error:'INVALID_DEPTH', exp};
  const node = getNodeChoices(exp).find(choice => choice.id === nodeId);
  if (!node) return {ok:false, error:'INVALID_NODE', exp};
  startSlice(exp, 'node', nodeId);
  exp.room = createRoom(exp, node, depth);
  exp.stage = 'room';
  return {ok:true, message:'节点已进入；收益需守住本节点这一波才可带回', exp};
}

function markDefeated(exp, events) {
  if (exp.defeated) return;
  exp.hero.hp = 0;
  exp.defeated = true;
  exp.injury = {runs:2, auraLevelPenalty:1, repairEfficiencyBps:5000};
  exp.injuryPending = true;
  // Only CURRENT unsecured reward is halved, per material kind and array kind.
  for (const id of Object.keys(exp.pending.materials)) exp.pending.materials[id] = Math.floor(exp.pending.materials[id] / 2);
  exp.pending.shards = Math.floor(exp.pending.shards / 2);
  for (const key of ['treasures','blueprints','tokens']) exp.pending[key] = exp.pending[key].slice(0, Math.floor(exp.pending[key].length / 2));
  if (events) events.push({type:'heroDefeated', tick:exp.room.tick, sliceToken:exp.sliceToken, injury:copy(exp.injury)});
}
function finishRoom(exp, events) {
  if (exp.room.resolved) return;
  exp.room.resolved = true;
  exp.stage = 'awaitWave';
  if (events) events.push({type:'roomComplete', tick:exp.room.tick, sliceToken:exp.sliceToken, defeated:exp.defeated});
}
function distance(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
function moveToward(actor, target, speed) {
  const d = distance(actor, target);
  if (d > 0) {
    const ratio = Math.min(1, speed / d);
    actor.x = Math.max(24, Math.min(936, actor.x + (target.x - actor.x) * ratio));
    actor.y = Math.max(24, Math.min(516, actor.y + (target.y - actor.y) * ratio));
  }
}
function damageEnemy(exp, enemy, amount, events, source) {
  if (enemy.hp <= 0) return;
  enemy.hp = Math.max(0, enemy.hp - amount);
  events.push({type:'enemyHit', tick:exp.room.tick, sliceToken:exp.sliceToken, enemyId:enemy.id, damage:amount, source});
  if (enemy.hp === 0) events.push({type:'enemyDefeated', tick:exp.room.tick, sliceToken:exp.sliceToken, enemyId:enemy.id});
}
function tickBattle(exp, events) {
  const room = exp.room;
  room.tick += 1;
  room.elapsedTicks += 1;
  room.skillCdTicks = Math.max(0, room.skillCdTicks - 1);
  room.skillCd = room.skillCdTicks / 60;
  room.attackCdTicks = Math.max(0, room.attackCdTicks - 1);
  const living = room.enemies.filter(enemy => enemy.hp > 0);
  if (living.length === 0) { finishRoom(exp, events); return; }
  const position = {x:room.roomX, y:room.roomY};
  let target = living[0];
  for (const enemy of living) if (distance(position, enemy) < distance(position, target)) target = enemy;
  const gap = distance(position, target);
  // Approach, then kite while the attack cools down. Stable array order breaks ties.
  if (gap > 80) moveToward(position, target, exp.hero.moveSpeedMilli / 1000);
  else if (gap < 55 && room.attackCdTicks > 0) moveToward(position,
    {x:position.x * 2 - target.x, y:position.y * 2 - target.y}, exp.hero.moveSpeedMilli / 1500);
  room.roomX = position.x;
  room.roomY = position.y;
  exp.hero.roomX = position.x;
  exp.hero.roomY = position.y;
  if (distance(position, target) <= 90 && room.attackCdTicks === 0) {
    damageEnemy(exp, target, exp.hero.damage, events, 'attack');
    room.attackCdTicks = exp.hero.attackIntervalTicks;
  }
  for (const enemy of living) {
    if (enemy.hp <= 0) continue;
    enemy.attackCdTicks = Math.max(0, enemy.attackCdTicks - 1);
    if (distance(enemy, position) > enemy.range) moveToward(enemy, position, enemy.moveSpeedMilli / 1000);
    if (distance(enemy, position) <= enemy.range && enemy.attackCdTicks === 0) {
      const amount = Math.max(1, enemy.damage - exp.hero.armor);
      exp.hero.hp = Math.max(0, exp.hero.hp - amount);
      enemy.attackCdTicks = enemy.attackIntervalTicks;
      events.push({type:'heroHit', tick:room.tick, sliceToken:exp.sliceToken, enemyId:enemy.id, damage:amount});
      if (exp.hero.hp === 0) { markDefeated(exp, events); finishRoom(exp, events); return; }
    }
  }
  if (room.enemies.every(enemy => enemy.hp <= 0)) finishRoom(exp, events);
}

/**
 * Synchronous bounded fixed-step replay. 0..36000 integer ticks, invalid -> RangeError.
 * Waiting/decision stages never tick, and excess ticks STOP at room completion.
 * @param {any} exp @param {number} ticks @returns {any[]}
 */
export function stepRoom(exp, ticks = 1) {
  if (!Number.isSafeInteger(ticks) || ticks < 0 || ticks > 36000) throw new RangeError('INVALID_TICKS');
  const events = [];
  if (!exp || exp.stage !== 'room' || !exp.room || exp.room.resolved) return events;
  if (exp.room.type !== 'battle' && exp.room.type !== 'shortcut') return events;
  for (let i = 0; i < ticks && exp.stage === 'room'; i++) tickBattle(exp, events);
  return events;
}

function paymentQuote(cost, command, exp) {
  const paid = {materials:{}, shards:0, hp:nonnegative(cost.hp)};
  const available = command.availableMaterials;
  if (cost.materials || cost.materialTotal) {
    if (!available || typeof available !== 'object' || Array.isArray(available)) return {error:'MATERIALS_REQUIRED'};
    const keys = Object.keys(available).sort();
    if (keys.some(id => !Number.isSafeInteger(available[id]) || available[id] < 0)) return {error:'INVALID_AVAILABLE_RESOURCES'};
    if (cost.materialTotal) {
      let remaining = cost.materialTotal;
      // Named basket, stable metal/wood/herb/crystal order, no unknown currency accepted.
      for (const id of ['metal','wood','herb','crystal']) {
        const amount = Math.min(nonnegative(available[id]), remaining);
        if (amount) paid.materials[id] = amount;
        remaining -= amount;
      }
      if (remaining > 0) return {error:'INSUFFICIENT_MATERIALS'};
    } else {
      for (const id of Object.keys(cost.materials).sort()) {
        if (nonnegative(available[id]) < cost.materials[id]) return {error:'INSUFFICIENT_MATERIALS'};
        paid.materials[id] = cost.materials[id];
      }
    }
  }
  if (cost.shards) {
    if (!Number.isSafeInteger(command.availableShards) || command.availableShards < 0) return {error:'SHARDS_REQUIRED'};
    if (command.availableShards < cost.shards) return {error:'INSUFFICIENT_SHARDS'};
    paid.shards = cost.shards;
  }
  paid.hp = Math.min(exp.hero.hp, paid.hp);
  return {cost:paid};
}

/**
 * skill: AoE, initially ready, real CD ticks stored in room.skillCdTicks (seconds
 * alias room.skillCd); no out-of-room skills. option: zero-based index or optionId;
 * optional sliceToken guards queued stale commands. Material/shard payments REQUIRE
 * command.availableMaterials / availableShards. Success returns exact cost and
 * paymentToken; caller debits those external resources ONCE, AT ACCEPTANCE, not at
 * wave payout (even if the subsequent wave fails). Caller serializes this command
 * with its inventory transaction. HP costs are local and already applied; do not
 * charge them again. No external object or main-run inventory is mutated here.
 * @param {any} exp @param {any} command @returns {any}
 */
export function roomCommand(exp, command) {
  if (!exp || exp.stage !== 'room' || !exp.room || exp.room.resolved) return {ok:false, error:'INVALID_STAGE'};
  if (!command || typeof command !== 'object') return {ok:false, error:'INVALID_COMMAND'};
  if (command.sliceToken !== undefined && command.sliceToken !== exp.sliceToken) return {ok:false, error:'STALE_TOKEN'};
  if (exp.defeated) return {ok:false, error:'HERO_DEFEATED'};
  const room = exp.room;
  const battle = room.type === 'battle' || room.type === 'shortcut';
  if (command.type === 'skill') {
    if (!battle) return {ok:false, error:'NOT_BATTLE'};
    if (room.skillCdTicks > 0) return {ok:false, error:'SKILL_COOLDOWN'};
    const events = [];
    room.skillCdTicks = exp.hero.skillCooldownTicks;
    room.skillCd = room.skillCdTicks / 60;
    const amount = Math.max(1, Math.floor(exp.hero.damage * exp.hero.skillMultiplierBps / 10000));
    for (const enemy of room.enemies) damageEnemy(exp, enemy, amount, events, 'skill');
    if (room.enemies.every(enemy => enemy.hp <= 0)) finishRoom(exp, events);
    return {ok:true, events, cooldownTicks:room.skillCdTicks, sliceToken:exp.sliceToken};
  }
  if (command.type !== 'option') return {ok:false, error:'INVALID_COMMAND'};
  if (battle) return {ok:false, error:'NOT_CHOICE_ROOM'};
  const index = command.optionId !== undefined ? room.options.findIndex(o => o.id === command.optionId) : command.index;
  if (!Number.isSafeInteger(index) || index < 0 || index >= room.options.length) return {ok:false, error:'INVALID_OPTION'};
  const option = room.options[index];
  const quote = paymentQuote(option.cost, command, exp);
  if (quote.error) return {ok:false, error:quote.error};
  exp.pending = withHeroYield(option.reward, exp.hero.heroYield);
  if (option.loseTreasure && exp.pending.treasures.length) exp.pending.treasures.pop();
  exp.hero.hp = Math.min(exp.hero.maxHp, Math.max(0, exp.hero.hp - quote.cost.hp - (option.damage || 0)) + (option.heal || 0));
  room.optionIndex = index;
  room.elapsedTicks += option.delayTicks || 0;
  exp.wave.roomDelayTicks = option.delayTicks || 0;
  exp.wave.budgetBonusBps += option.waveBudgetBps || 0;
  const events = [];
  if (exp.hero.hp === 0) markDefeated(exp, events);
  finishRoom(exp, events);
  return {ok:true, cost:quote.cost, paymentToken:exp.sliceToken + ':option', sliceToken:exp.sliceToken,
    message:option.skip ? '已绕过；仍需守住本节点的一波防守' : '收益暂存，待守波成功', events};
}

/**
 * Return costs one EMPTY slice/wave, never refunds past costs or discards rewards
 * already handed to the main run. Allowed before a node, after settlement, or
 * after route completion; NOT while a room/wave is unresolved or after return.
 * @param {any} exp @returns {any}
 */
export function beginReturn(exp) {
  if (!exp || exp.returned || exp.finishReason === 'defenseFailed' ||
      !['map','nodeChoice','done'].includes(exp.stage)) return {ok:false, error:'INVALID_STAGE'};
  if (exp.stage === 'done' && exp.finishReason !== 'routeComplete') return {ok:false, error:'INVALID_STAGE'};
  startSlice(exp, 'return', 'return');
  exp.room = null;
  exp.stage = 'awaitWave';
  exp.finished = false;
  return {ok:true, exp, sliceToken:exp.sliceToken, wave:copy(exp.wave)};
}

/**
 * Exactly-once per active token. Optional THIRD token argument protects asynchronous
 * wave callbacks across nodes; integration MUST pass the token it started with.
 * Two-argument form is synchronous compatibility and cannot identify a stale old
 * callback during a different active wave. A boolean false is an accepted failed
 * wave (ok:true, success:false), no reward; only its caller settles the main run.
 * Rewards, injury and receipts are DETACHED copies. Never decrement existing loot.
 * @param {any} exp @param {boolean} success @param {string} [sliceToken]
 * @returns {any}
 */
export function completeWave(exp, success, sliceToken = exp && exp.sliceToken) {
  if (typeof success !== 'boolean') return {ok:false, error:'INVALID_WAVE_RESULT'};
  if (!exp || !sliceToken || sliceToken !== exp.sliceToken) return {ok:false, error:'STALE_TOKEN'};
  if (exp.consumedTokens.includes(sliceToken)) return {ok:false, error:'TOKEN_CONSUMED'};
  if (exp.stage !== 'awaitWave') return {ok:false, error:'INVALID_STAGE'};
  const kind = exp.kind;
  let reward = emptyReward();
  if (success && kind === 'node') {
    reward = rewardCopy(exp.pending);
    for (const token of reward.tokens) {
      if (token.type === 'recruit' && !exp.recruitedHeroes.includes(token.heroId)) exp.recruitedHeroes.push(token.heroId);
    }
    exp.recruitedHeroes.sort();
  }
  const injury = exp.injuryPending ? copy(exp.injury) : null;
  exp.injuryPending = false;
  exp.consumedTokens.push(sliceToken);
  exp.completedWaves += 1;
  if (success) exp.successfulWaves += 1;
  exp.pending = emptyReward();
  exp.wave = null;
  if (!success) {
    exp.stage = 'done'; exp.finished = true; exp.finishReason = 'defenseFailed';
  } else if (kind === 'return') {
    exp.returned = true; exp.finished = true; exp.stage = 'done'; exp.finishReason = 'returned';
  } else {
    exp.graph.completed.push(exp.room.nodeId);
    if (exp.room.type === 'shortcut') { exp.graph.shortcutUsed = true; exp.graph.cursor = exp.graph.columns.length; }
    else exp.graph.cursor += 1;
    exp.finished = exp.graph.cursor >= exp.graph.columns.length;
    exp.stage = exp.finished ? 'done' : 'nodeChoice';
    exp.finishReason = exp.finished ? 'routeComplete' : null;
  }
  return {ok:true, success, reward, injury, defeated:exp.defeated, returned:exp.returned,
    finished:exp.finished, kind, sliceToken, completedWaves:exp.completedWaves,
    message:!success ? '防守失败，本节点收益不发放' : kind === 'return' ? '已回防，无节点收益' : '本节点收益可并入本趟，图纸仍待成功撤离'};
}
