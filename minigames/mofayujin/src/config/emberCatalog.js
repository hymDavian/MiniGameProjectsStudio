// @ts-check
import { publicAsset } from '../ui/publicAsset.js';
import { buildCodexCatalog, CODEX_THRESHOLDS } from '../systems/codex/index.js';

export const CATALOG_KEYS = Object.freeze(['towers', 'points', 'affixes', 'relics', 'incidents', 'balance']);
export const DONATION_RELIC_IDS = Object.freeze(['ember_crown', 'long_clock', 'citadel_core', 'phoenix_ember']);
export const EFFECT_STATS = Object.freeze([
  'enemyHp', 'enemySpeed', 'enemyArmor', 'towerDamage', 'attackSpeed',
  'harvestSpeed', 'yield', 'rare', 'rareMultiplier', 'capacity', 'coreHp',
  'repair', 'skillCooldown', 'aoeRadius', 'pierce', 'killHeal', 'arrowShots',
  'overcap', 'protection', 'salvage', 'waveBudget', 'waveCount', 'splitCount',
  'splitHp', 'corrosion', 'corrosionInterval', 'corrosionStep', 'corrosionCap',
  'killYield', 'thiefCount', 'thiefEscape', 'mirrorCount', 'refluxInterval',
  'voidBite', 'tide', 'collectorCount', 'revive',
]);
const HOOKS = ['enemyDeath', 'interval', 'waveStart', 'waveEnd', 'kill', 'batchStart', 'accept'];
const DURATIONS = ['run', 'batch', 'nextWave', 'nextBatch'];
const ACTIONS = ['relicOffer', 'hiddenCollector', 'pauseHarvest', 'echoDifficulty', 'skip'];
const MATERIALS = ['metal', 'wood', 'herb', 'crystal'];
const TOWER_IDS = ['arrow', 'frost', 'cannon', 'repair', 'amp', 'sorcery'];
const ENEMY_IDS = ['bone_walker', 'bomb_spore', 'scrap_crawler', 'blight_moth', 'miasma_shroom', 'shield_guard', 'library_wraith', 'rift_spawn', 'moss_zombie', 'crystal_bat'];
const AFFIX_IDS = ['iron_wall', 'gale', 'overgrowth', 'corrosion', 'void_harvest', 'scavenger', 'greed', 'mirror', 'reflux', 'void_bite', 'long_night', 'tide', 'plated_skin', 'swift_pack', 'hefty_hide', 'brittle_shell'];
const INCIDENT_IDS = ['rift_leak', 'wandering_merchant', 'fallen_beacon', 'miasma_surge', 'old_echo', 'bone_picker', 'ember_whisper', 'rusted_cairn', 'thorn_grove'];
const OUTPUTS = [...MATERIALS, 'blueprint', 'scroll', 'relic', 'hero_fragment'];
/** @type {Record<string,number>} */
const POINT_SLOTS = { ruins: 6, forest: 7, library: 7, rift: 8, crypt: 7 };
/** @type {Record<string,string>} */
const MODULE_KINDS = { frost_ring: 'frost', skycannon: 'cannon', pillar: 'amp' };
/** @typedef {{table:string,id:string,field:string,code:string,message:string}} Diagnostic */
/** @typedef {{towers:any[],points:any[],affixes:any[],relics:any[],incidents:any[],balance:Record<string,any>,rooms?:Record<string,any>}} Catalog */
/** @typedef {(url:string)=>Promise<{ok:boolean,status:number,json:()=>Promise<any>}>} CatalogFetcher */
/** @typedef {{issue:Function,number:Function,choice:Function,cost:Function,unique:Function,effects:Function}} Checks */
/** @param {any} value @returns {value is Record<string,any>} */
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
/** @param {any} value */
const finite = value => typeof value === 'number' && Number.isFinite(value);
/** @param {any} value @returns {any[]} */
const list = value => Array.isArray(value) ? value : [];

/** @param {Diagnostic[]} errors @returns {Checks} */
function makeChecks(errors) {
  /** @param {string} table @param {any} id @param {string} field @param {string} code @param {string} message */
  const issue = (table, id, field, code, message) => errors.push({ table, id: String(id ?? ''), field, code, message });
  /** @param {any} value @param {string} table @param {any} id @param {string} field @param {number} min @param {number} max @param {boolean} [integer] */
  function number(value, table, id, field, min, max, integer = false) {
    if (!finite(value) || value < min || value > max || (integer && !Number.isInteger(value)))
      issue(table, id, field, 'NUMBER_RANGE', `需要${integer ? '整数' : '有限数值'}，范围[${min},${max}]。`);
  }
  /** @param {any} value @param {readonly string[]} allowed @param {string} table @param {any} id @param {string} field */
  function choice(value, allowed, table, id, field) {
    if (!allowed.includes(value)) issue(table, id, field, 'ENUM_VALUE', `允许值：${allowed.join(', ')}。`);
  }
  /** @param {any} value @param {string} table @param {any} id @param {string} field @param {string[]} [allowed] */
  function cost(value, table, id, field, allowed = MATERIALS) {
    if (!record(value) || !Object.keys(value).length) return issue(table, id, field, 'COST_REQUIRED', '需要非空材料/付款对象。');
    for (const [key, amount] of Object.entries(value)) {
      choice(key, allowed, table, id, `${field}.${key}`);
      number(amount, table, id, `${field}.${key}`, 1, Number.MAX_SAFE_INTEGER, true);
    }
  }
  /** @param {any} rows @param {string} table @param {string} key */
  function unique(rows, table, key) {
    const seen = new Set();
    for (const row of list(rows)) {
      if (!record(row)) { issue(table, '', '', 'ROW_OBJECT', '每条配置必须是对象。'); continue; }
      const id = row[key];
      if (typeof id !== 'string' || !/^[a-z][a-z0-9_]*$/.test(id)) issue(table, id, key, 'ID_FORMAT', 'ID必须是小写下划线标识。');
      else if (seen.has(id)) issue(table, id, key, 'DUPLICATE_ID', 'ID重复。');
      seen.add(id);
    }
    return seen;
  }
  /** @param {any} effects @param {string} table @param {any} id @param {boolean} [required] */
  function effects(effects, table, id, required = true) {
    if (!Array.isArray(effects) || (required && !effects.length)) return issue(table, id, 'effects', 'EFFECTS_REQUIRED', '需要效果数组。');
    effects.forEach((effect, index) => {
      const field = `effects.${index}`;
      if (!record(effect)) return issue(table, id, field, 'EFFECT_OBJECT', '效果必须是对象。');
      choice(effect.stat, EFFECT_STATS, table, id, `${field}.stat`);
      choice(effect.op, ['add', 'mul', 'max'], table, id, `${field}.op`);
      number(effect.value, table, id, `${field}.value`, effect.op === 'mul' ? Number.MIN_VALUE : 0, Number.MAX_SAFE_INTEGER);
      if (effect.hook !== undefined) choice(effect.hook, HOOKS, table, id, `${field}.hook`);
      if (effect.duration !== undefined) choice(effect.duration, DURATIONS, table, id, `${field}.duration`);
      if (table === 'relics' && effect.op === 'mul' && (effect.stat === 'skillCooldown' ? effect.value > 1 : effect.value < 1)) issue(table, id, field, 'RELIC_PENALTY', '遗物不得降低现有收益。');
    });
  }
  return { issue, number, choice, cost, unique, effects };
}

/** Pure validation: no mutation, DOM, SDK, clock, IO or randomness.
 * @param {unknown} tables @returns {{ok:boolean,valid:boolean,errors:Diagnostic[]}}
 */
export function validateCatalog(tables) {
  /** @type {Diagnostic[]} */
  const errors = [];
  const c = makeChecks(errors);
  if (!record(tables)) c.issue('catalog', '', '', 'OBJECT_REQUIRED', '配置必须是六表对象。');
  else if (checkJson(tables, '', new Set(), c)) {
    checkTables(tables, c);
    const b = record(tables.balance) ? tables.balance : {};
    checkBalance(b, c); checkEnemies(b.enemies, c); checkModules(b.modules, c);
    checkTowers(tables.towers, c); checkPoints(tables.points, b.enemies, c);
    checkAffixes(tables.affixes, c); checkRelics(tables.relics, c);
    checkRuleReferences(tables, c); checkIncidents(tables.incidents, c);
  }
  return { ok: errors.length === 0, valid: errors.length === 0, errors };
}

/** @param {any} value @param {string} path @param {Set<any>} seen @param {Checks} c @returns {boolean} */
function checkJson(value, path, seen, c) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean' || finite(value)) return true;
  if ((Array.isArray(value) || record(value)) && !seen.has(value)) {
    const proto = Object.getPrototypeOf(value);
    if (!Array.isArray(value) && proto !== Object.prototype && proto !== null) { c.issue('catalog', '', path, 'JSON_ONLY', '配置仅允许普通JSON对象。'); return false; }
    seen.add(value);
    let valid = true;
    for (const [key, child] of Object.entries(value)) {
      if (['__proto__', 'constructor', 'prototype'].includes(key)) { c.issue('catalog', '', `${path}.${key}`, 'UNSAFE_KEY', '不允许原型相关键。'); valid = false; }
      else if (!checkJson(child, `${path}.${key}`, seen, c)) valid = false;
    }
    seen.delete(value);
    return valid;
  }
  c.issue('catalog', '', path, 'JSON_ONLY', '配置不允许非JSON值、非有限数值或循环引用。');
  return false;
}

/** @param {Record<string,any>} t @param {Checks} c */
function checkTables(t, c) {
  for (const [key, count] of Object.entries({ towers: 6, points: 5, affixes: 16, relics: 32, incidents: 9 })) {
    if (!Array.isArray(t[key])) c.issue(key, '', '', 'ARRAY_REQUIRED', '配置表必须是数组。');
    if (list(t[key]).length !== count) c.issue(key, '', '', 'TABLE_COUNT', `需要${count}条记录。`);
    c.unique(t[key], key, 'id');
    for (const row of list(t[key]).filter(record)) for (const field of ['name', 'description'])
      if (typeof row[field] !== 'string' || !row[field].trim()) c.issue(key, row.id, field, 'TEXT_REQUIRED', '需要可读名称和说明。');
  }
  if (!record(t.balance)) c.issue('balance', '', '', 'OBJECT_REQUIRED', '平衡表必须是对象。');
  if (t.rooms !== undefined && !record(t.rooms)) c.issue('rooms', '', '', 'OBJECT_REQUIRED', '可选房间表必须是对象。');
}

/** @param {Record<string,any>} b @param {Checks} c */
function checkBalance(b, c) {
  c.number(b.version, 'balance', '', 'version', 1, 1, true); c.number(b.tickRate, 'balance', '', 'tickRate', 60, 60, true);
  for (const key of ['threatWindow', 'baseBudget', 'tutorialBudget', 'waveInterval', 'wavesPerBatch', 'spawnInterval', 'harvestSeconds', 'coreHp', 'collectorHp']) c.number(b[key], 'balance', '', key, 1, Number.MAX_SAFE_INTEGER, true);
  c.number(b.growth, 'balance', '', 'growth', 1, 10);
  if (b.tutBudget !== undefined && b.tutBudget !== b.tutorialBudget) c.issue('balance', '', 'tutBudget', 'ALIAS_MISMATCH', '教学预算别名必须一致。');
  c.cost(b.initialTemporary, 'balance', '', 'initialTemporary', ['metal', 'wood', 'crystal']); c.cost(b.materialValues, 'balance', '', 'materialValues');
  for (const key of MATERIALS) if (!record(b.materialValues) || !Object.prototype.hasOwnProperty.call(b.materialValues, key)) c.issue('balance', '', `materialValues.${key}`, 'MATERIAL_REQUIRED', '缺少材料估值。');
  for (const key of ['enemies', 'projectiles', 'effects']) c.number(b.limits?.[key], 'balance', '', `limits.${key}`, 1, 10000, true);
  const curves = { stack: [20, 26, 32], salvageRates: [0, 0.08, 0.14, 0.2, 0.25], ringCapacities: [6, 8, 10, 12, 14, 16] };
  for (const [key, expected] of Object.entries(curves)) if (JSON.stringify(b[key]) !== JSON.stringify(expected)) c.issue('balance', '', key, 'CURVE_MISMATCH', '曲线与策划基线不符。');
  for (const key of ['firstLossProtection', 'baseProtection', 'maxProtection', 'eliteChance', 'sellRefund']) c.number(b[key], 'balance', '', key, 0, 1);
  if (b.maxProtection !== 0.35) c.issue('balance', '', 'maxProtection', 'PROTECTION_CAP', '失败保护上限为35%。');
  c.number(b.stability?.safe, 'balance', '', 'stability.safe', 1.3, 1.3); c.number(b.stability?.risky, 'balance', '', 'stability.risky', 0.9, 0.9);
  for (const key of ['baseChance', 'depthStep', 'maxChance']) c.number(b.incidentRules?.[key], 'balance', '', `incidentRules.${key}`, 0, 1);
  if (record(b.eliteCharge)) {
    c.number(b.eliteCharge.interval, 'balance', '', 'eliteCharge.interval', 1, 100000, true);
    c.number(b.eliteCharge.duration, 'balance', '', 'eliteCharge.duration', 1, 100000, true);
    c.number(b.eliteCharge.speedMul, 'balance', '', 'eliteCharge.speedMul', 1, 5);
    c.number(b.eliteCharge.minDistance, 'balance', '', 'eliteCharge.minDistance', 0, 2000);
  }
  c.number(b.affixRules?.maxLayers, 'balance', '', 'affixRules.maxLayers', 3, 3, true); c.number(b.relicRules?.maxHeld, 'balance', '', 'relicRules.maxHeld', 6, 6, true);
  const weights = b.relicRules?.rarityWeights;
  if (!record(weights) || Object.values(weights).some(value => !finite(value) || value <= 0) || Object.values(weights).reduce((sum, value) => sum + value, 0) !== 100) c.issue('balance', '', 'relicRules.rarityWeights', 'WEIGHT_SUM', '遗物权重必须为正且合计100。');
  for (const stat of EFFECT_STATS) {
    if (!list(b.effects?.statWhitelist).includes(stat)) c.issue('balance', '', 'effects.statWhitelist', 'STAT_MISSING', `缺少白名单${stat}。`);
    c.number(b.effects?.defaults?.[stat], 'balance', '', `effects.defaults.${stat}`, 0, Number.MAX_SAFE_INTEGER);
  }
  for (const stat of list(b.effects?.statWhitelist)) c.choice(stat, EFFECT_STATS, 'balance', '', 'effects.statWhitelist');
}

/** @param {any} rows @param {Checks} c */
function checkEnemies(rows, c) {
  const ids = c.unique(rows, 'balance.enemies', 'kind');
  if (!Array.isArray(rows) || rows.length !== 10) c.issue('balance', '', 'enemies', 'ENEMY_COUNT', '需要十种敌人。');
  for (const id of ENEMY_IDS) if (!ids.has(id)) c.issue('balance.enemies', id, 'kind', 'MISSING_ID', '缺少敌人定义。');
  for (const e of list(rows).filter(record)) {
    for (const key of ['cost', 'hp', 'damage', 'speed', 'range', 'attackCooldown']) c.number(e[key], 'balance.enemies', e.kind, key, 1, Number.MAX_SAFE_INTEGER, key !== 'speed' && key !== 'range');
    c.number(e.armor, 'balance.enemies', e.kind, 'armor', 0, 0.99); c.number(e.shield, 'balance.enemies', e.kind, 'shield', 0, Number.MAX_SAFE_INTEGER, true);
    if (typeof e.flying !== 'boolean') c.issue('balance.enemies', e.kind, 'flying', 'BOOLEAN_REQUIRED', '需要布尔值。');
    if (e.drops !== undefined) c.cost(e.drops, 'balance.enemies', e.kind, 'drops');
    if (e.explosion !== undefined) {
      if (!record(e.explosion)) c.issue('balance.enemies', e.kind, 'explosion', 'OBJECT_REQUIRED', '爆炸特性必须是对象。');
      else for (const key of ['damage', 'radius']) c.number(e.explosion[key], 'balance.enemies', e.kind, `explosion.${key}`, 1, 10000);
    }
  }
}

/** @param {any} rows @param {Checks} c */
function checkModules(rows, c) {
  c.unique(rows, 'balance.modules', 'id');
  if (!Array.isArray(rows) || rows.length !== 3) c.issue('balance', '', 'modules', 'MODULE_COUNT', '需要三个预置模块。');
  for (const m of list(rows).filter(record)) {
    c.choice(m.id, Object.keys(MODULE_KINDS), 'balance.modules', m.id, 'id');
    if (m.kind !== MODULE_KINDS[m.id]) c.issue('balance.modules', m.id, 'kind', 'REFERENCE', '模块塔类型不匹配。');
    const slots = m.id === 'pillar' ? 1 : 2;
    c.number(m.slots, 'balance.modules', m.id, 'slots', slots, slots, true); c.number(m.level, 'balance.modules', m.id, 'level', 2, 2, true);
    c.cost(m.cost, 'balance.modules', m.id, 'cost');
    for (const key of ['hp', 'cooldown', 'range']) c.number(m[key], 'balance.modules', m.id, key, 1, 10000);
  }
}

/** @param {any} rows @param {Checks} c */
function checkTowers(rows, c) {
  const ids = new Set(list(rows).filter(record).map(row => row.id));
  for (const id of TOWER_IDS) if (!ids.has(id)) c.issue('towers', id, 'id', 'MISSING_ID', '缺少基础塔。');
  for (const tower of list(rows).filter(record)) {
    if (!Array.isArray(tower.levels) || tower.levels.length !== 3) c.issue('towers', tower.id, 'levels', 'LEVEL_COUNT', '塔必须有三级。');
    list(tower.levels).forEach((level, i) => {
      if (!record(level)) return c.issue('towers', tower.id, `levels.${i}`, 'OBJECT_REQUIRED', '等级必须是对象。');
      if (level.level !== i + 1) c.issue('towers', tower.id, `levels.${i}.level`, 'LEVEL_ORDER', '等级必须按1、2、3排序。');
      c.cost(level.cost, 'towers', tower.id, `levels.${i}.cost`, ['metal', 'wood', 'crystal']);
      for (const key of ['hp', 'cooldown']) c.number(level[key], 'towers', tower.id, `levels.${i}.${key}`, 1, 100000, true);
      c.number(level.range, 'towers', tower.id, `levels.${i}.range`, 260, 1920); c.number(level.damage, 'towers', tower.id, `levels.${i}.damage`, 0, 100000);
      c.choice(level.damageType, ['physical', 'magic', 'none'], 'towers', tower.id, `levels.${i}.damageType`);
      if (typeof level.flying !== 'boolean') c.issue('towers', tower.id, `levels.${i}.flying`, 'BOOLEAN_REQUIRED', '需要对空布尔属性。');
      for (const key of ['slow', 'harvestAmp', 'amp']) if (level[key] !== undefined) c.number(level[key], 'towers', tower.id, `levels.${i}.${key}`, 0, 1);
      for (const key of ['repair', 'aoeRadius', 'slowDuration']) if (level[key] !== undefined) c.number(level[key], 'towers', tower.id, `levels.${i}.${key}`, 1, 10000);
    });
  }
}

/** @param {any} rows @param {any} enemies @param {Checks} c */
function checkPoints(rows, enemies, c) {
  const ids = new Set(list(rows).filter(record).map(row => row.id));
  const enemyIds = new Set(list(enemies).filter(record).map(row => row.kind));
  for (const id of Object.keys(POINT_SLOTS)) if (!ids.has(id)) c.issue('points', id, 'id', 'MISSING_ID', '缺少关卡点。');
  for (const p of list(rows).filter(record)) {
    if (p.towerSlots !== POINT_SLOTS[p.id]) c.issue('points', p.id, 'towerSlots', 'SLOT_COUNT', '点位塔数必须固定为6/7/7/8/7。');
    c.number(p.collectorCount, 'points', p.id, 'collectorCount', 3, 3, true); c.number(p.pointMul, 'points', p.id, 'pointMul', 0.1, 10); c.number(p.harvestMultiplier, 'points', p.id, 'harvestMultiplier', 0.1, 10);
    if (!Array.isArray(p.outputs) || !p.outputs.length) c.issue('points', p.id, 'outputs', 'OUTPUT_REQUIRED', '需要固定产出池。');
    for (const output of list(p.outputs)) c.choice(output, OUTPUTS, 'points', p.id, 'outputs');
    if (!Array.isArray(p.roster) || !p.roster.length) c.issue('points', p.id, 'roster', 'ROSTER_REQUIRED', '需要非空怪物池。');
    const seen = new Set();
    for (const e of list(p.roster)) {
      if (!record(e)) { c.issue('points', p.id, 'roster', 'ROW_OBJECT', '怪物权重项必须是对象。'); continue; }
      if (!enemyIds.has(e.kind) || seen.has(e.kind)) c.issue('points', p.id, 'roster.kind', 'REFERENCE', '敌人引用无效或重复。');
      seen.add(e.kind); c.number(e.weight, 'points', p.id, `roster.${e.kind}.weight`, 1, 10000, true);
    }
    if (list(p.roster).filter(record).reduce((sum, e) => sum + (finite(e.weight) ? e.weight : 0), 0) !== 100) c.issue('points', p.id, 'roster', 'WEIGHT_SUM', '点位怪物权重合计必须为100。');
    c.number(p.environment?.poisonDps, 'points', p.id, 'environment.poisonDps', 0, 100); c.number(p.environment?.extraAffixLayers, 'points', p.id, 'environment.extraAffixLayers', 0, 1, true);
    if (p.id === 'library' && p.harvestMultiplier !== 1.4) c.issue('points', p.id, 'harvestMultiplier', 'LIBRARY_DURATION', '书库基础耗时为1.4倍。');
    if (p.id === 'rift' && (p.pointMul !== 1.4 || p.environment?.extraAffixLayers !== 1)) c.issue('points', p.id, 'environment', 'RIFT_RULE', '裂隙强度1.4倍且额外一层词缀。');
  }
}

/** @param {any} rows @param {Checks} c */
function checkAffixes(rows, c) {
  const ids = new Set(list(rows).filter(record).map(row => row.id));
  for (const id of AFFIX_IDS) if (!ids.has(id)) c.issue('affixes', id, 'id', 'MISSING_ID', '缺少词缀。');
  for (const row of list(rows).filter(record)) {
    c.number(row.weight, 'affixes', row.id, 'weight', 1, 10000, true); c.number(row.minDepth, 'affixes', row.id, 'minDepth', 1, 100, true);
    c.choice(row.rarity, ['common', 'uncommon', 'rare'], 'affixes', row.id, 'rarity');
    if (row.exclusiveGroup !== null) c.choice(row.exclusiveGroup, ['survival', 'reward', 'tempo'], 'affixes', row.id, 'exclusiveGroup');
    for (const key of ['penalty', 'tutorial']) if (typeof row[key] !== 'boolean') c.issue('affixes', row.id, key, 'BOOLEAN_REQUIRED', '需要布尔值。');
    if (row.penalty && row.minDepth < 2) c.issue('affixes', row.id, 'minDepth', 'TUTORIAL_PENALTY', '深度1不能抽惩罚词缀。');
    if (row.tutorial && !['iron_wall', 'gale', 'long_night'].includes(row.id)) c.issue('affixes', row.id, 'tutorial', 'TUTORIAL_POOL', '新手只允许三个温和词缀。');
    if (row.unlock !== undefined) {
      c.choice(row.unlock?.kind, ['initial', 'codex'], 'affixes', row.id, 'unlock.kind');
      if (row.unlock?.kind === 'codex' && !CODEX_THRESHOLDS.includes(row.unlock.count)) c.issue('affixes', row.id, 'unlock.count', 'CODEX_THRESHOLD', '图鉴门槛只允许10/25/45/70。');
      if (row.tutorial && row.unlock?.kind !== 'initial') c.issue('affixes', row.id, 'unlock', 'TUTORIAL_LOCK', '新手词缀不能被图鉴锁定。');
    }
    c.effects(row.effects, 'affixes', row.id);
  }
}

/** @param {any} rows @param {Checks} c */
function checkRelics(rows, c) {
  for (const row of list(rows).filter(record)) {
    c.choice(row.series, ['offense', 'harvest', 'stakes'], 'relics', row.id, 'series'); c.choice(row.rarity, ['common', 'rare', 'legendary'], 'relics', row.id, 'rarity');
    c.number(row.maxStacks, 'relics', row.id, 'maxStacks', 2, 2, true); c.choice(row.applicability, ['always', 'harvest'], 'relics', row.id, 'applicability');
    if (typeof row.tutorial !== 'boolean') c.issue('relics', row.id, 'tutorial', 'BOOLEAN_REQUIRED', '需要布尔值。');
    if (!Array.isArray(row.requires) || row.requires.some(item => item !== 'harvest')) c.issue('relics', row.id, 'requires', 'APPLICABILITY', 'requires只允许harvest条件。');
    if (row.series === 'harvest' && (row.applicability !== 'harvest' || !list(row.requires).includes('harvest'))) c.issue('relics', row.id, 'requires', 'HARVEST_REQUIREMENT', '采集系必须过滤无采集点情形。');
    const locked = DONATION_RELIC_IDS.includes(row.id);
    if (!record(row.unlock) || (locked ? row.unlock.kind !== 'donation' || row.unlock.id !== row.id : !['initial', 'codex'].includes(row.unlock.kind))) c.issue('relics', row.id, 'unlock', 'UNLOCK_REQUIRED', '初始/图鉴池与捐献凭证契约不符。');
    if (row.unlock?.kind === 'codex' && !CODEX_THRESHOLDS.includes(row.unlock.count)) c.issue('relics', row.id, 'unlock.count', 'CODEX_THRESHOLD', '图鉴门槛只允许10/25/45/70。');
    if (row.tutorial && row.unlock?.kind !== 'initial') c.issue('relics', row.id, 'unlock', 'TUTORIAL_LOCK', '六件新手遗物必须初始开放。');
    c.effects(row.effects, 'relics', row.id);
    if (row.tutorial && list(row.effects).some(e => !record(e) || e.op !== 'mul')) c.issue('relics', row.id, 'effects', 'TUTORIAL_EFFECT', '新手遗物只允许简单乘法效果。');
  }
  if (list(rows).filter(row => record(row) && row.tutorial).length !== 6) c.issue('relics', '', 'tutorial', 'TUTORIAL_COUNT', '需要六件新手简单遗物。');
  for (const series of ['offense', 'harvest', 'stakes']) if (list(rows).filter(row => record(row) && row.series === series).length < 8) c.issue('relics', series, 'series', 'SERIES_COUNT', '每系至少需要八件遗物。');
}

/** @param {Record<string,any>} t @param {Checks} c */
function checkRuleReferences(t, c) {
  const b = record(t.balance) ? t.balance : {};
  if (b.codexRules !== undefined) {
    if (JSON.stringify(b.codexRules?.thresholds) !== JSON.stringify(CODEX_THRESHOLDS) || b.codexRules?.poolOnly !== true) c.issue('balance', '', 'codexRules', 'CODEX_POOL_ONLY', '图鉴固定10/25/45/70，且只扩随机池。');
    for (const threshold of CODEX_THRESHOLDS) if (![...list(t.affixes), ...list(t.relics)].some(row => row?.unlock?.kind === 'codex' && row.unlock.count === threshold)) c.issue('balance', String(threshold), 'codexRules', 'CODEX_CONTENT_MISSING', '每档里程碑必须引用真实扩池内容。');
  }
  const affixes = list(t.affixes).filter(record), relics = list(t.relics).filter(record);
  for (const key of ['affixRules', 'relicRules']) {
    const pool = list(b[key]?.tutorialPool), entries = key === 'affixRules' ? affixes : relics;
    if (pool.length !== (key === 'affixRules' ? 3 : 6) || new Set(pool).size !== pool.length) c.issue('balance', '', `${key}.tutorialPool`, 'TUTORIAL_COUNT', '新手池数量不符或重复。');
    for (const id of pool) if (!entries.some(row => row.id === id && row.tutorial)) c.issue('balance', id, `${key}.tutorialPool`, 'REFERENCE', '新手引用不存在或未标记。');
  }
  const donations = list(b.relicRules?.donationPool);
  if (donations.length !== 4 || new Set(donations).size !== 4) c.issue('balance', '', 'relicRules.donationPool', 'DONATION_COUNT', '需要四件不同的圣所遗物。');
  for (const id of DONATION_RELIC_IDS) if (!donations.includes(id) || !relics.some(row => row.id === id && row.unlock?.kind === 'donation')) c.issue('balance', id, 'relicRules.donationPool', 'REFERENCE', '圣所引用不存在或未锁定。');
  if (record(b.affixRules?.exclusiveGroups)) for (const [group, ids] of Object.entries(b.affixRules.exclusiveGroups)) for (const id of list(ids)) if (!affixes.some(row => row.id === id && row.exclusiveGroup === group)) c.issue('balance', id, `affixRules.exclusiveGroups.${group}`, 'REFERENCE', '互斥组引用与词缀不一致。');
}

/** @param {any} rows @param {Checks} c */
function checkIncidents(rows, c) {
  const ids = new Set(list(rows).filter(record).map(row => row.id));
  for (const id of INCIDENT_IDS) if (!ids.has(id)) c.issue('incidents', id, 'id', 'MISSING_ID', '缺少变局卡。');
  for (const row of list(rows).filter(record)) {
    c.number(row.weight, 'incidents', row.id, 'weight', 1, 10000, true);
    if (!Array.isArray(row.options) || row.options.length < 2 || row.options.length > 3) c.issue('incidents', row.id, 'options', 'OPTION_COUNT', '变局需要2—3个选项。');
    c.unique(row.options, `incidents.${row.id}.options`, 'id');
    if (!list(row.options).some(o => record(o) && o.skip === true)) c.issue('incidents', row.id, 'options', 'SKIP_REQUIRED', '每个事件必须可以拒绝或跳过。');
    for (const o of list(row.options).filter(record)) {
      const id = `${row.id}/${o.id}`;
      if (typeof o.skip !== 'boolean') c.issue('incidents', id, 'skip', 'BOOLEAN_REQUIRED', 'skip必须是布尔值。');
      c.effects(o.effects, 'incidents', id, false); if (o.cost !== undefined) c.cost(o.cost, 'incidents', id, 'cost', ['temporaryValue', 'lootStacks']);
      if (!Array.isArray(o.actions)) c.issue('incidents', id, 'actions', 'ARRAY_REQUIRED', '需要显式actions数组。');
      for (const action of list(o.actions)) checkAction(action, id, c);
    }
  }
}

/** @param {any} a @param {string} id @param {Checks} c */
function checkAction(a, id, c) {
  if (!record(a)) return c.issue('incidents', id, 'actions', 'ACTION_OBJECT', '动作必须是对象。');
  c.choice(a.type, ACTIONS, 'incidents', id, 'actions.type');
  if (a.type === 'relicOffer' && a.rarity !== undefined) c.choice(a.rarity, ['common', 'rare', 'legendary'], 'incidents', id, 'actions.rarity');
  if (a.when !== undefined) c.choice(a.when, ['waveEnd'], 'incidents', id, 'actions.when');
  if (a.type === 'hiddenCollector') { c.number(a.durationMultiplier, 'incidents', id, 'actions.durationMultiplier', 2, 2); if (a.guaranteedRare !== true) c.issue('incidents', id, 'actions.guaranteedRare', 'RARE_REQUIRED', '隐藏点必出稀有宝物。'); }
  if (a.type === 'pauseHarvest') c.number(a.waves, 'incidents', id, 'actions.waves', 1, 1, true);
  if (a.type === 'echoDifficulty') { c.number(a.multiplier, 'incidents', id, 'actions.multiplier', 1.3, 1.3); c.choice(a.starts, ['nextBatch'], 'incidents', id, 'actions.starts'); }
}

export class CatalogValidationError extends Error {
  /** @param {Diagnostic[]} diagnostics */
  constructor(diagnostics) {
    super(diagnostics.map(e => `${e.table}[${e.id}].${e.field}: ${e.message}`).join('\n'));
    this.name = 'CatalogValidationError'; this.code = 'CATALOG_INVALID'; this.diagnostics = diagnostics;
  }
}

/** Copy and recursively freeze without freezing caller-owned data.
 * @template T @param {T} value @returns {T}
 */
function frozenCopy(value) {
  if (Array.isArray(value)) return /** @type {T} */ (Object.freeze(value.map(frozenCopy)));
  if (record(value)) {
    /** @type {Record<string,any>} */
    const copy = {};
    for (const [key, child] of Object.entries(value)) copy[key] = frozenCopy(child);
    return /** @type {T} */ (Object.freeze(copy));
  }
  return value;
}

/** Pure constructor for tests; throws CatalogValidationError on invalid configuration.
 * @param {unknown} tables @returns {Catalog}
 */
export function createCatalog(tables) {
  const result = validateCatalog(tables);
  if (!result.ok) throw new CatalogValidationError(result.errors);
  const source = /** @type {Catalog} */ (tables);
  const catalog = frozenCopy({ towers: source.towers, points: source.points, affixes: source.affixes, relics: source.relics, incidents: source.incidents, balance: source.balance,
    ...(source.rooms !== undefined ? { rooms: source.rooms } : {}) });
  buildCodexCatalog(catalog); // Bind immutable source rows before createRun's first draw.
  return catalog;
}

/** Fetches only data/*.json via publicAsset; never writes application state.
 * @param {CatalogFetcher} [fetcher] Injectable adapter for non-browser tests.
 * @returns {Promise<Catalog>}
 */
export async function loadCatalog(fetcher = globalThis.fetch) {
  if (typeof fetcher !== 'function') throw new Error('CATALOG_FETCH_UNAVAILABLE: 请提供fetch适配器。');
  const entries = await Promise.all([...CATALOG_KEYS, 'rooms'].map(async key => {
    const response = await fetcher(publicAsset(`data/${key}.json`));
    if (!response || !response.ok) throw new Error(`CATALOG_HTTP_ERROR: ${key}.json (${response?.status ?? 'no response'})`);
    let value;
    try { value = await response.json(); }
    catch (error) { throw new Error(`CATALOG_JSON_ERROR: ${key}.json (${error instanceof Error ? error.message : String(error)})`); }
    return /** @type {[string,any]} */ ([key, value]);
  }));
  /** @type {Record<string,any>} */
  const tables = {};
  for (const [key, value] of entries) tables[key] = value;
  return createCatalog(tables);
}
