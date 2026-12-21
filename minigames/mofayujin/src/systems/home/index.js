/** M4/M5 跨局经营纯规则。无 DOM、存储、SDK、随机数或本地时钟。
 * revision 只由仓储成功提交递增。HOME_BALANCE 经济曲线为文档留白处的可调本地平衡参数。
 */
import { deriveCodexView } from '../codex/index.js';
import { BUILDINGS, HEROES, MODULES, MILESTONE_REWARD_KEYS, MILESTONE_SHARD_REWARDS, DAILY_GOALS, DAILY_GOAL_IDS, dailyGoalById } from './definitions.js';
export { BUILDINGS, HEROES, MODULES, MILESTONE_REWARD_KEYS, MILESTONE_SHARD_REWARDS, DAILY_GOALS, DAILY_GOAL_IDS, dailyGoalById } from './definitions.js';

const freeze = value => {
  if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); }
  return value;
};
export const MATERIALS = freeze(['metal', 'wood', 'herb', 'crystal']);
export const TECHNOLOGIES = freeze([
  { id: 'ringCapacity', name: '戒指扩容', branch: 'ring', maxLevel: 5, description: '每级增加2格，6格逐步扩展到16格。' },
  { id: 'stack', name: '材料堆叠', branch: 'ring', maxLevel: 2, description: '每级增加6，单格材料20→26→32。' },
  { id: 'packing', name: '自动装包', branch: 'ring', maxLevel: 1, description: '开放自动装包策略。' },
  { id: 'salvage', name: '残骸回收', branch: 'salvage', maxLevel: 4, description: '成功撤离回收率依次为8%、14%、20%、25%。' },
  { id: 'autoRepair', name: '自动维修', branch: 'auto', maxLevel: 3, description: '开放并强化自动维修优先级。' },
  { id: 'autoUpgrade', name: '自动升级', branch: 'auto', maxLevel: 3, description: '开放并强化自动升级优先级。' },
  { id: 'autoSkill', name: '自动技能', branch: 'auto', maxLevel: 3, description: '开放并强化自动技能条件。' },
  { id: 'autoHarvest', name: '自动采集', branch: 'auto', maxLevel: 3, description: '开放并强化自动采集策略。' },
  { id: 'heroAura', name: '英雄光环', branch: 'hero', maxLevel: 3, description: '每级提升英雄光环强度10%。' },
  { id: 'heroYield', name: '探索收益', branch: 'hero', maxLevel: 3, description: '每级提升英雄采集光环收益12%。' },
  { id: 'healing', name: '疗愈术', branch: 'hero', maxLevel: 3, description: '降低祭坛疗伤费用，提升维修效率。' },
  { id: 'harvest', name: '快速采集', branch: 'gather', maxLevel: 4, description: '每级缩短读取时长8%，最多缩短30%。' },
  { id: 'rarity', name: '稀有勘探', branch: 'gather', maxLevel: 3, description: '每级增加稀有出现概率1.5个百分点。' },
  { id: 'insurance', name: '归魂护符', branch: 'insurance', maxLevel: 1, description: '失败材料护持比例由20%提高到35%。' },
  { id: 'towerPower', name: '塔阵强化', branch: 'auto', maxLevel: 3, description: '每级提高防御塔输出5%。' },
]);
export const HOME_BALANCE = freeze({
  starter: { metal: 180, wood: 140, herb: 80, crystal: 40 },
  buildingBase: {
    workshop: { metal: 60, wood: 40 }, library: { metal: 50, wood: 50 }, greenhouse: { wood: 60, herb: 20 },
    altar: { metal: 60, herb: 40 }, warehouse: { metal: 40, wood: 60 }, ringWorkshop: { metal: 40, wood: 30 }, trainingGround: { metal: 50, wood: 40, herb: 20 },
  },
  researchBase: { metal: 40, wood: 20, crystal: 5 }, researchMsPerLevel: 60000, tutorialResearchMs: 10000,
  baseWarehouse: 1000, warehousePerLevel: 1500,
  exchangeInput: 4, exchangeOutput: 1, maxHeroLevel: 10, maxEquipment: 5,
  idleMaxMs: 8 * 60 * 60 * 1000, idleTickMs: 60 * 1000, herbPerMinutePerLevel: 2, metalPerMinutePerWarehouse: 1,
  donationRequired: 1,
  // 与 public/data/relics.json 的稳定ID一致；只有已成功带回的独立凭证可被消耗。
  donationRelics: ['ember_crown', 'long_clock', 'citadel_core', 'phoenix_ember'],
});
const byId = (list, id) => list.find(item => item.id === id);
const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value) && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
const integer = (value, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(value) && value >= 0 && value <= max;
const identifier = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(value);
const text = value => typeof value === 'string' && value.length > 0 && value.length <= 160 && value.trim() === value;
const keysOnly = (value, keys) => record(value) && Object.keys(value).every(key => keys.includes(key));
const copy = value => JSON.parse(JSON.stringify(value));
const fail = (error, message) => ({ ok: false, error, message });
const level = (profile, group, id) => profile[group][id] || 0;
const unitCost = cost => Object.fromEntries(MATERIALS.filter(key => cost[key] > 0).map(key => [key, cost[key]]));
const multiplyCost = (cost, multiplier) => unitCost(Object.fromEntries(MATERIALS.map(key => [key, (cost[key] || 0) * multiplier])));
const stringArray = value => Array.isArray(value) && value.every(text) && new Set(value).size === value.length;
// 拒绝稀疏数组、访问器、序列化钩子、循环和自定义原型；校验及克隆不执行用户对象代码。
function plainData(value, seen = new Set(), depth = 0) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (typeof value !== 'object' || depth > 32 || seen.has(value)) return false;
  if (Array.isArray(value) ? Object.getPrototypeOf(value) !== Array.prototype : !record(value)) return false;
  const descriptors = Object.getOwnPropertyDescriptors(value);
  const names = Reflect.ownKeys(descriptors);
  if (Array.isArray(value)) {
    if (names.length !== value.length + 1 || !names.includes('length')) return false;
    for (let index = 0; index < value.length; index++) if (!own(descriptors, String(index))) return false;
  }
  seen.add(value);
  for (const key of names) {
    if (Array.isArray(value) && key === 'length') continue;
    const d = descriptors[key];
    if (typeof key !== 'string' || key === '__proto__' || key === 'constructor' || key === 'prototype' || !own(d, 'value') || !d.enumerable || !plainData(d.value, seen, depth + 1)) return false;
  }
  seen.delete(value);
  return true;
}

/** now 为调用方可选传入的可信毫秒时间；默认0不建立挂机基线。 */
export function createProfile(now = 0) {
  return {
    schemaVersion: 1, revision: 0, materials: { ...HOME_BALANCE.starter }, modules: [], buildings: {}, tech: {},
    heroes: { mage: { level: 1, equipment: [0, 0, 0], injury: 0 } }, selectedHero: 'mage',
    progress: { runs: 0, firstLoss: false, tutorial: 0, blueprints: [], unlockedPoints: ['ruins'], seen: [], donations: {}, relicUnlocks: [], affixHistory: [], milestoneClaims: [] },
    idleAt: integer(now) ? now : 0, daily: { day: '', rift: 0, ads: {}, goals: emptyDailyGoals('') }, receipts: [], treasures: {}, research: null,
  };
}

/**
 * 结算首次达到的图鉴里程碑碎片；纯函数，不改动入参。
 * @param {any} profile @param {number} seenCount 已去重的图鉴发现数
 * @returns {{profile:any, granted:string[]}}
 */
export function claimMilestoneShards(profile, seenCount) {
  const next = copy(profile);
  const progress = next.progress || (next.progress = {});
  next.shards = Number.isSafeInteger(next.shards) ? next.shards : 0;
  const claims = Array.isArray(progress.milestoneClaims) ? [...progress.milestoneClaims] : [];
  const granted = [];
  for (const key of MILESTONE_REWARD_KEYS) {
    const threshold = Number(key);
    if (Number.isFinite(seenCount) && seenCount >= threshold && !claims.includes(key)) {
      next.shards = (Number.isSafeInteger(next.shards) ? next.shards : 0) + (MILESTONE_SHARD_REWARDS[key] || 0);
      claims.push(key); granted.push(key);
    }
  }
  progress.milestoneClaims = claims;
  return { profile: next, granted };
}

function zeroGoalProgress() { return Object.fromEntries(DAILY_GOALS.map(g => [g.id, 0])); }
/** 空每日目标结构；day 为可信日历日 YYYY-MM-DD，空串表示尚未对齐当日。 */
export function emptyDailyGoals(day = '') { return { day, progress: zeroGoalProgress(), claimed: [] }; }

function validGoalGoals(goals) {
  if (!record(goals) || !keysOnly(goals, ['day', 'progress', 'claimed'])) return false;
  if (typeof goals.day !== 'string' || (goals.day !== '' && !/^\d{4}-\d{2}-\d{2}$/.test(goals.day))) return false;
  if (!record(goals.progress) || !Object.keys(goals.progress).every(k => DAILY_GOAL_IDS.includes(k))) return false;
  if (!Object.values(goals.progress).every(v => integer(v))) return false;
  return Array.isArray(goals.claimed) && new Set(goals.claimed).size === goals.claimed.length
    && goals.claimed.every(id => DAILY_GOAL_IDS.includes(id));
}

/** 旧档内存补默认空 goals；不改动入参。 */
export function normalizeDailyGoals(daily) {
  const next = record(daily) ? { ...daily } : { day: '', rift: 0, ads: {} };
  if (!validGoalGoals(next.goals)) next.goals = emptyDailyGoals(next.day || '');
  return next;
}

/**
 * 迁移功能上线前的旧档：补齐后加字段默认值（每日目标 goals、里程碑 claims、宝物、研究）。
 * 纯函数，不改动入参；只补缺失默认，不删除或改写已有内容。
 */
export function migrateLegacyProfile(profile) {
  const p = record(profile) ? { ...profile } : {};
  const progress = record(p.progress) ? { ...p.progress } : {};
  if (!Array.isArray(progress.milestoneClaims)) progress.milestoneClaims = [];
  p.progress = progress;
  p.daily = normalizeDailyGoals(p.daily);
  if (!Object.prototype.hasOwnProperty.call(p, 'treasures')) p.treasures = {};
  if (!Object.prototype.hasOwnProperty.call(p, 'research')) p.research = null;
  return p;
}

/** 可信日与 goals.day 不一致时清空当日进度与已领；day 不可用则不重置。纯函数，深克隆返回。 */
export function rollDailyGoals(profile, day) {
  const next = copy(profile);
  const goals = record(next.daily?.goals) ? next.daily.goals : null;
  const aligned = typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day);
  if (!aligned) {
    if (!goals) next.daily = normalizeDailyGoals(next.daily);
    return next;
  }
  if (!goals || goals.day !== day) next.daily = { ...(next.daily || {}), goals: emptyDailyGoals(day) };
  return next;
}

/** 派生每日目标视图；day 可用时按当日对齐（不回写档案）。 */
export function dailyGoalView(profile, day) {
  const aligned = typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day);
  const goals = record(profile?.daily?.goals) ? profile.daily.goals : emptyDailyGoals('');
  const progress = record(goals.progress) ? goals.progress : {};
  const claimed = Array.isArray(goals.claimed) ? goals.claimed : [];
  return DAILY_GOALS.map(g => {
    const raw = integer(progress[g.id]) ? progress[g.id] : 0;
    const stale = aligned && goals.day !== day;
    const value = stale ? 0 : raw;
    return { id: g.id, name: g.name, target: g.target, reward: g.reward, description: g.description, metric: g.metric,
      progress: Math.min(value, g.target), done: value >= g.target, claimed: stale ? false : claimed.includes(g.id) };
  });
}

/** 领取达标每日目标碎片；纯函数，不改动入参。 */
export function claimDailyGoal(profile, goalId) {
  const def = dailyGoalById(goalId);
  if (!def) return fail('UNKNOWN_GOAL', '没有这个每日目标。');
  const goals = record(profile?.daily?.goals) ? profile.daily.goals : null;
  const progress = record(goals?.progress) ? goals.progress : {};
  const claimed = Array.isArray(goals?.claimed) ? goals.claimed : [];
  const current = integer(progress[def.id]) ? progress[def.id] : 0;
  if (claimed.includes(def.id)) return fail('ALREADY_CLAIMED', '这个目标今日已经领取过。');
  if (current < def.target) return fail('PREREQUISITE', '目标尚未达成。');
  const next = copy(profile);
  next.daily = next.daily || {};
  next.daily.goals = { day: goals.day, progress: { ...progress }, claimed: [...claimed, def.id] };
  next.shards = (integer(next.shards) ? next.shards : 0) + def.reward;
  return { ok: true, profile: next, granted: def.id, reward: def.reward };
}

/** 当前版长期档案白名单；未知运行态字段不被悄悄持久化或静默删除。 */
export function validateProfile(profile) {
  const invalid = () => fail('INVALID_PROFILE', '档案结构或数值无效，请重新读取存档。');
  const fields = ['schemaVersion', 'revision', 'materials', 'modules', 'buildings', 'tech', 'heroes', 'selectedHero', 'progress', 'idleAt', 'daily', 'receipts', 'shards', 'treasures', 'research'];
  if (!plainData(profile) || !keysOnly(profile, fields) || profile.schemaVersion !== 1 || !integer(profile.revision) || !integer(profile.idleAt)) return invalid();
  if (!keysOnly(profile.materials, MATERIALS) || !MATERIALS.every(key => integer(profile.materials[key]))) return invalid();
  if (!keysOnly(profile.buildings, BUILDINGS.map(item => item.id)) || !Object.entries(profile.buildings).every(([id, value]) => integer(value, byId(BUILDINGS, id).maxLevel))) return invalid();
  if (!keysOnly(profile.tech, TECHNOLOGIES.map(item => item.id)) || !Object.entries(profile.tech).every(([id, value]) => integer(value, byId(TECHNOLOGIES, id).maxLevel))) return invalid();
  if (!keysOnly(profile.heroes, HEROES.map(item => item.id)) || !own(profile.heroes, 'mage') || typeof profile.selectedHero !== 'string' || !byId(HEROES, profile.selectedHero) || !own(profile.heroes, profile.selectedHero)) return invalid();
  if (own(profile, 'treasures') && (!record(profile.treasures) || !Object.entries(profile.treasures).every(([id, count]) => identifier(id) && integer(count)))) return invalid();
  if (profile.research !== undefined && profile.research !== null) {
    const r = profile.research;
    const definition = record(r) ? byId(TECHNOLOGIES, r.id) : null;
    if (!definition || !keysOnly(r, ['id', 'level', 'startedAt', 'completesAt']) || !integer(r.level, definition.maxLevel) || r.level < 1 || r.level !== (profile.tech[r.id] || 0) + 1 || !integer(r.startedAt) || r.startedAt <= 0 || !integer(r.completesAt) || r.completesAt < r.startedAt) return invalid();
  }
  for (const hero of Object.values(profile.heroes)) {
    if (!keysOnly(hero, ['level', 'equipment', 'injury']) || !integer(hero.level, 10) || hero.level < 1 || !integer(hero.injury, 2) || !Array.isArray(hero.equipment) || hero.equipment.length !== 3 || !hero.equipment.every(item => integer(item, HOME_BALANCE.maxEquipment))) return invalid();
  }
  if (!Array.isArray(profile.modules) || profile.modules.length > 1000 || new Set(profile.modules.map(item => item?.id)).size !== profile.modules.length) return invalid();
  for (const item of profile.modules) {
    if (!keysOnly(item, ['id', 'kind', 'cost']) || !identifier(item.id) || !byId(MODULES, item.kind) || !keysOnly(item.cost, MATERIALS) || !Object.values(item.cost).every(value => integer(value)) || !Object.values(item.cost).some(value => value > 0)) return invalid();
  }
  const p = profile.progress;
  if (!keysOnly(p, ['runs', 'firstLoss', 'tutorial', 'blueprints', 'unlockedPoints', 'seen', 'donations', 'relicUnlocks', 'affixHistory', 'milestoneClaims']) || !integer(p.runs) || typeof p.firstLoss !== 'boolean' || !integer(p.tutorial)) return invalid();
  if (!['blueprints', 'unlockedPoints', 'seen', 'relicUnlocks'].every(key => stringArray(p[key])) || !p.unlockedPoints.includes('ruins') || !p.unlockedPoints.every(id => ['ruins', 'forest', 'library', 'rift', 'crypt'].includes(id))) return invalid();
  if (!Array.isArray(p.milestoneClaims) || new Set(p.milestoneClaims).size !== p.milestoneClaims.length || !p.milestoneClaims.every(id => MILESTONE_REWARD_KEYS.includes(id))) return invalid();
  if (!record(p.donations) || !Object.entries(p.donations).every(([id, amount]) => identifier(id) && integer(amount))) return invalid();
  if (!Array.isArray(p.affixHistory) || p.affixHistory.length > 2 || !p.affixHistory.every(value => Array.isArray(value) && value.length <= 3 && stringArray(value))) return invalid();
  if (!keysOnly(profile.daily, ['day', 'rift', 'ads', 'goals']) || typeof profile.daily.day !== 'string' || (profile.daily.day !== '' && !/^\d{4}-\d{2}-\d{2}$/.test(profile.daily.day)) || !integer(profile.daily.rift, 1) || !record(profile.daily.ads) || !Object.entries(profile.daily.ads).every(([key, value]) => identifier(key) && integer(value)) || !validGoalGoals(profile.daily.goals)) return invalid();
  if (!Array.isArray(profile.receipts) || !profile.receipts.every(value => typeof value === 'string' && value.length > 0 && value.length <= 256 && value.trim() === value) || new Set(profile.receipts).size !== profile.receipts.length || (own(profile, 'shards') && !integer(profile.shards))) return invalid();
  return { ok: true };
}

/** 比例值而非百分比文字。harvestSpeed 为读取时长乘数，autoLevel 是各自动科技等级表。 */
export function deriveHome(profile) {
  const t = profile.tech;
  return {
    capacity: 6 + 2 * (t.ringCapacity || 0), stack: 20 + 6 * (t.stack || 0), salvage: [0, 0.08, 0.14, 0.20, 0.25][t.salvage || 0],
    warehouse: HOME_BALANCE.baseWarehouse + HOME_BALANCE.warehousePerLevel * (profile.buildings.warehouse || 0),
    harvestSpeed: 1 - Math.min(0.3, (t.harvest || 0) * 0.08), rareBonus: (t.rarity || 0) * 0.015, auraBonus: (t.heroAura || 0) * 0.1,
    protection: t.insurance ? 0.35 : 0.2,
    autoLevel: Object.fromEntries(['autoRepair', 'autoUpgrade', 'autoSkill', 'autoHarvest'].map(id => [id, t[id] || 0])), towerBonus: (t.towerPower || 0) * 0.05,
  };
}

/** 图鉴只扩大下一趟随机池；可选catalog缺省时仅保守统计旧词缀/遗物ID。
 * 完整目录、分类与里程碑内容均从实际配置派生，查看不写入发现或数值奖励。
 */
export function deriveCodex(profile, catalog) {
  return deriveCodexView(profile, catalog);
}

/** 未持有英雄返回null；重伤次数只能在结算时消耗，派生无副作用。 */
export function deriveHero(profile, id = profile.selectedHero) {
  if (typeof id !== 'string' || !byId(HEROES, id) || !own(profile.heroes, id)) return null;
  const hero = profile.heroes[id];
  const base = { mage: { hp: 100, damage: 18, aura: 0.1, harvest: 0.1, repair: 30, room: 8 }, second: { hp: 140, damage: 15, aura: 0.08, harvest: 0.08, repair: 45, room: 10 }, third: { hp: 85, damage: 23, aura: 0.12, harvest: 0.15, repair: 24, room: 6 } }[id];
  const injured = hero.injury > 0;
  const auraLevel = Math.max(0, (profile.tech.heroAura || 0) - (injured ? 1 : 0));
  return {
    id, level: hero.level, hp: Math.round(base.hp * (1 + (hero.level - 1) * 0.1 + hero.equipment[2] * 0.08)),
    damage: Math.round(base.damage * (1 + (hero.level - 1) * 0.08 + hero.equipment[0] * 0.08)),
    aura: base.aura * (1 + auraLevel * 0.1 + hero.equipment[1] * 0.03) * (injured ? 0.9 : 1),
    harvestAura: base.harvest * (1 + (profile.tech.heroYield || 0) * 0.12), repair: Math.round(base.repair * (1 + (profile.tech.healing || 0) * 0.1) * (injured ? 0.5 : 1)),
    skillCooldown: byId(HEROES, id).skillCooldown, roomCooldown: base.room, injured,
  };
}

function requirementsFor(profile, command) {
  const result = [];
  const requireBuilding = (id, required = 1) => result.push({ type: 'building', id, level: required, met: level(profile, 'buildings', id) >= required, message: `需要${byId(BUILDINGS, id).name}${required}级。` });
  const requireBlueprint = id => result.push({ type: 'blueprint', id, met: profile.progress.blueprints.includes(id), message: `需要蓝图「${id}」。` });
  if (command.type === 'building' && (profile.buildings[command.id] || 0) === 2) result.push({ type: 'blueprintCount', count: 1, met: profile.progress.blueprints.length >= 1, message: '三级建筑需要至少拥有一张蓝图（不消耗）。' });
  if (command.type === 'research') {
    const tech = byId(TECHNOLOGIES, command.id);
    if (tech?.branch === 'ring') requireBuilding('ringWorkshop'); else requireBuilding('library');
    if (tech?.branch === 'hero') requireBuilding('altar');
    if ((profile.tech[command.id] || 0) >= 2 && tech?.branch !== 'ring') requireBuilding('library', 2);
  }
  if (['craft', 'equip'].includes(command.type)) requireBuilding('workshop');
  if (command.type === 'train') requireBuilding('trainingGround');
  if (['recruit', 'heal', 'donate'].includes(command.type)) requireBuilding('altar');
  if (command.type === 'exchange') requireBuilding('warehouse');
  if (command.type === 'idle') requireBuilding('greenhouse');
  if (command.type === 'unlock' && command.id === 'forest') requireBuilding('library');
  if (command.type === 'unlock' && command.id === 'library') requireBlueprint('书库遗志');
  if (command.type === 'unlock' && command.id === 'rift') {
    requireBuilding('library', 2);
    result.push({ type: 'blueprintCount', count: 3, met: profile.progress.blueprints.length >= 3, message: '裂隙需要拥有三张不同蓝图（不消耗）。' });
  }
  if (command.type === 'unlock' && command.id === 'crypt') requireBuilding('library');
  return result;
}

function idleQuote(profile, trustedNow) {
  const elapsed = profile.idleAt === 0 ? 0 : Math.min(trustedNow - profile.idleAt, HOME_BALANCE.idleMaxMs);
  const ticks = Math.floor(elapsed / HOME_BALANCE.idleTickMs);
  return {
    reward: unitCost({ herb: ticks * (profile.buildings.greenhouse || 0) * HOME_BALANCE.herbPerMinutePerLevel, metal: ticks * (profile.buildings.greenhouse ? profile.buildings.warehouse || 0 : 0) * HOME_BALANCE.metalPerMinutePerWarehouse }),
    elapsedMs: elapsed, maxElapsedMs: HOME_BALANCE.idleMaxMs,
    nextIdleAt: profile.idleAt === 0 || trustedNow - profile.idleAt > HOME_BALANCE.idleMaxMs ? trustedNow : profile.idleAt + ticks * HOME_BALANCE.idleTickMs,
  };
}

function calculateQuote(profile, command, trustedNow) {
  const { type, id } = command;
  const quote = { ok: true, type, id, cost: {}, requirements: [], level: 0, maxLevel: 1, reward: {} };
  if (type === 'building') {
    const definition = byId(BUILDINGS, id);
    if (!definition) return fail('UNKNOWN_BUILDING', '没有这种建筑。');
    quote.level = profile.buildings[id] || 0; quote.maxLevel = definition.maxLevel;
    quote.cost = multiplyCost(HOME_BALANCE.buildingBase[id], (quote.level + 1) ** 2);
    if (quote.level >= 1) quote.cost.crystal = 15 * quote.level;
    if (['greenhouse', 'warehouse'].includes(id)) {
      if (integer(trustedNow) && trustedNow > 0) {
        if (profile.idleAt > trustedNow) return { ...quote, ...fail('CLOCK_REVERSED', '历书时刻早于上次离塔结算，请稍后重试。') };
        const idle = idleQuote(profile, trustedNow);
        quote.reward = { ...idle.reward, idleMaterials: { ...idle.reward } };
        quote.nextIdleAt = trustedNow;
      } else {
        // 离线允许建筑升级，但暂停旧基线，避免新等级追溯旧时段的收益。
        quote.reward.idleMaterials = {}; quote.nextIdleAt = 0;
      }
    }
  } else if (type === 'research') {
    const definition = byId(TECHNOLOGIES, id);
    if (!definition) return fail('UNKNOWN_TECHNOLOGY', '没有这种科技。');
    quote.level = profile.tech[id] || 0; quote.maxLevel = definition.maxLevel;
    quote.durationMs = id === 'ringCapacity' && quote.level === 0 ? HOME_BALANCE.tutorialResearchMs : HOME_BALANCE.researchMsPerLevel * (quote.level + 1);
    quote.remainingMs = quote.durationMs; quote.phase = 'start';
    quote.cost = multiplyCost(HOME_BALANCE.researchBase, quote.level + 1);
    if (!integer(trustedNow) || trustedNow <= 0) return { ...quote, ...fail('TRUSTED_TIME_REQUIRED', '科技计时需要营地历书，普通玩法不受影响。') };
    if (profile.research) {
      const active = profile.research;
      quote.remainingMs = Math.max(0, active.completesAt - trustedNow);
      if (active.id !== id) return { ...quote, activeId: active.id, ...fail('RESEARCH_BUSY', '已有一项科技正在研究，请先完成当前研究。') };
      quote.cost = {}; quote.durationMs = active.completesAt - active.startedAt;
      quote.phase = quote.remainingMs > 0 ? 'waiting' : 'complete';
      if (trustedNow < active.startedAt) return { ...quote, ...fail('CLOCK_REVERSED', '历书时刻早于研究开始时间，请稍后重试。') };
      if (quote.remainingMs > 0) return { ...quote, ...fail('RESEARCH_PENDING', '科技研究尚未完成。') };
      return quote;
    }
    if (!integer(trustedNow + quote.durationMs)) return { ...quote, ...fail('INVALID_TIME', '研究结束时间超出有效范围。') };
  } else if (type === 'craft') {
    const definition = byId(MODULES, id);
    if (!definition) return fail('UNKNOWN_MODULE', '没有这种预置模块。');
    quote.cost = { ...definition.cost }; quote.slots = definition.slots;
    quote.usedSlots = profile.modules.reduce((sum, item) => sum + byId(MODULES, item.kind).slots, 0); quote.capacity = deriveHome(profile).capacity;
    if (quote.usedSlots + quote.slots > quote.capacity) return { ...quote, ...fail('CAPACITY_FULL', '预置模块占用已达戒指容量，请先扩容或使用现有模块。') };
  } else if (['train', 'equip', 'heal', 'selectHero'].includes(type)) {
    const hero = own(profile.heroes, id) ? profile.heroes[id] : null;
    if (!hero) return fail('HERO_NOT_OWNED', '尚未招募这位英雄。');
    if (type === 'train') {
      quote.level = hero.level; quote.maxLevel = Math.min(10, 1 + 3 * (profile.buildings.trainingGround || 0)); quote.cost = { metal: 30 * hero.level, herb: 20 * hero.level };
    } else if (type === 'equip') {
      if (!integer(command.slot, 2)) return fail('INVALID_SLOT', '装备槽位必须为0、1或2。');
      quote.level = hero.equipment[command.slot]; quote.maxLevel = HOME_BALANCE.maxEquipment; quote.cost = { metal: 35 * (quote.level + 1), crystal: 10 * (quote.level + 1) };
    } else if (type === 'heal') {
      if (!hero.injury) return fail('NOT_INJURED', '这位英雄没有需要治疗的重伤。');
      quote.cost = { herb: Math.ceil(40 * hero.injury * (1 - (profile.tech.healing || 0) * 0.15)) };
    }
  } else if (type === 'recruit') {
    if (!byId(HEROES, id) || id === 'mage') return fail('UNKNOWN_HERO', '没有可招募的这位英雄。');
    if (own(profile.heroes, id)) return fail('ALREADY_OWNED', '已经拥有这位英雄。');
    if (command.payment === 'shards') {
      quote.shards = 3;
      if ((profile.shards || 0) < 3) return { ...quote, ...fail('INSUFFICIENT_SHARDS', '招募需要3枚共享英雄碎片。') };
    } else if (command.payment === 'materials') {
      const material = command.material ?? 'metal';
      if (!MATERIALS.includes(material)) return fail('INVALID_MATERIAL', '请选择有效的招募材料。');
      quote.cost = { [material]: 200 };
    } else return fail('PAYMENT_REQUIRED', '请明确选择碎片招募或材料招募。');
  } else if (type === 'exchange') {
    if (!MATERIALS.includes(command.from) || !MATERIALS.includes(command.to) || command.from === command.to) return fail('INVALID_EXCHANGE', '请选择两种不同的有效材料。');
    if (!integer(command.amount) || command.amount < HOME_BALANCE.exchangeInput || command.amount % HOME_BALANCE.exchangeInput !== 0) return fail('INVALID_AMOUNT', '兑换投入数量必须为4的整数倍。');
    quote.cost = { [command.from]: command.amount }; quote.reward = { [command.to]: command.amount / HOME_BALANCE.exchangeInput * HOME_BALANCE.exchangeOutput }; quote.rate = { input: HOME_BALANCE.exchangeInput, output: HOME_BALANCE.exchangeOutput };
  } else if (type === 'idle') {
    if (!integer(trustedNow) || trustedNow <= 0) return fail('TRUSTED_TIME_REQUIRED', '暂时无法取得营地历书，离塔产出领取已停用，普通玩法不受影响。');
    if (profile.idleAt > trustedNow) return fail('CLOCK_REVERSED', '历书时刻早于上次领取时间，请稍后重试。');
    Object.assign(quote, idleQuote(profile, trustedNow));
  } else if (type === 'unlock') {
    if (!['forest', 'library', 'rift', 'crypt'].includes(id)) return fail('UNKNOWN_POINT', '没有可解锁的这个地点。');
    if (profile.progress.unlockedPoints.includes(id)) return fail('ALREADY_UNLOCKED', '这个地点已经解锁。');
    if (id === 'forest') quote.cost = { metal: 200 };
  } else if (type === 'donate') {
    if (!HOME_BALANCE.donationRelics.includes(id)) return fail('UNKNOWN_DONATION', '没有这个遗物凭证捐献项目。');
    if (command.material !== undefined || (command.amount !== undefined && command.amount !== 1)) return fail('INVALID_AMOUNT', '每次捐献消耗一枚对应遗物凭证，不接受普通材料。');
    if (profile.progress.relicUnlocks.includes(id)) return fail('ALREADY_UNLOCKED', '这个遗物已经解锁。');
    quote.voucherCost = { [id]: 1 }; quote.donation = 1;
    if ((profile.progress.donations[id] || 0) < 1) return { ...quote, ...fail('INSUFFICIENT_VOUCHERS', '需要先成功带回这件遗物的独立捐献凭证。') };
  } else if (type === 'claimGoal') {
    const def = dailyGoalById(id);
    if (!def) return fail('UNKNOWN_GOAL', '没有这个每日目标。');
    const goals = record(profile.daily?.goals) ? profile.daily.goals : null;
    const progress = record(goals?.progress) ? goals.progress : {};
    const claimed = Array.isArray(goals?.claimed) ? goals.claimed : [];
    const current = integer(progress[def.id]) ? progress[def.id] : 0;
    if (claimed.includes(def.id)) return fail('ALREADY_CLAIMED', '这个目标今日已经领取过。');
    if (current < def.target) return fail('PREREQUISITE', '目标尚未达成。');
    quote.reward.shards = def.reward;
  } else return fail('UNKNOWN_COMMAND', '不支持这项经营操作。');
  quote.requirements = requirementsFor(profile, command);
  const unmet = quote.requirements.find(item => !item.met);
  if (unmet) return { ...quote, ...fail('PREREQUISITE', unmet.message) };
  if (['building', 'research', 'train', 'equip'].includes(type) && quote.level >= quote.maxLevel) return { ...quote, ...fail('MAX_LEVEL', '已达到当前等级上限。') };
  const missing = MATERIALS.find(key => (quote.cost[key] || 0) > profile.materials[key]);
  if (missing) return { ...quote, ...fail('INSUFFICIENT_MATERIALS', `材料不足：${{ metal: '金属', wood: '木材', herb: '草药', crystal: '魔晶' }[missing]}需要${quote.cost[missing]}。`) };
  const warehouse = deriveHome(profile).warehouse + (type === 'building' && id === 'warehouse' ? HOME_BALANCE.warehousePerLevel : 0);
  if (MATERIALS.some(key => profile.materials[key] - (quote.cost[key] || 0) + (quote.reward[key] || 0) > warehouse && (quote.reward[key] || 0) > 0)) return { ...quote, warehouse, ...fail('WAREHOUSE_FULL', '仓库容量不足，请先消耗材料或升级仓库；本次未领取、未扣费。') };
  return quote;
}

/** UI唯一报价源；失败也尽量保留cost/maxLevel；enabled使用ok。 */
export function getHomeQuote(profile, command, trustedNow = 0, trustedDay = null) {
  const valid = validateProfile(profile);
  if (!valid.ok) return valid;
  if (!record(command) || !plainData(command) || !identifier(command.type) || (command.id !== undefined && !text(command.id))) return fail('INVALID_COMMAND', '经营指令格式无效。');
  return calculateQuote(rollDailyGoals(profile, trustedDay), command, trustedNow);
}

/** 纯克隆；失败不扣费。成功仍须提交仓储，写失败不得将克隆作为已保存进度。 */
export function homeCommand(profile, command, trustedNow = 0, trustedDay = null) {
  const aligned = rollDailyGoals(profile, trustedDay);
  const quote = getHomeQuote(aligned, command, trustedNow, trustedDay);
  if (!quote.ok) return fail(quote.error, quote.message);
  const next = copy(aligned);
  MATERIALS.forEach(key => { next.materials[key] = next.materials[key] - (quote.cost[key] || 0) + (quote.reward[key] || 0); });
  const { type, id } = command;
  if (type === 'building') {
    next.buildings[id] = quote.level + 1;
    if (quote.nextIdleAt !== undefined) next.idleAt = quote.nextIdleAt;
  }
  else if (type === 'research') {
    if (quote.phase === 'complete') { next.tech[id] = next.research.level; next.research = null; }
    else next.research = { id, level: quote.level + 1, startedAt: trustedNow, completesAt: trustedNow + quote.durationMs };
  }
  else if (type === 'craft') {
    let sequence = 1; let instanceId;
    const occupied = new Set(next.modules.map(item => item.id));
    do { instanceId = `module:${profile.revision}:${id}:${sequence++}`; } while (occupied.has(instanceId));
    next.modules.push({ id: instanceId, kind: id, cost: { ...quote.cost } });
  } else if (type === 'train') next.heroes[id].level++;
  else if (type === 'equip') next.heroes[id].equipment[command.slot]++;
  else if (type === 'recruit') { if (quote.shards) next.shards = (next.shards || 0) - quote.shards; next.heroes[id] = { level: 1, equipment: [0, 0, 0], injury: 0 }; }
  else if (type === 'heal') next.heroes[id].injury = 0;
  else if (type === 'selectHero') next.selectedHero = id;
  else if (type === 'idle') next.idleAt = quote.nextIdleAt;
  else if (type === 'unlock') next.progress.unlockedPoints.push(id);
  else if (type === 'donate') { next.progress.donations[id] -= quote.donation; next.progress.relicUnlocks.push(id); }
  else if (type === 'claimGoal') {
    const res = claimDailyGoal(next, id);
    if (!res.ok) return fail(res.error, res.message);
    Object.assign(next, res.profile);
  }
  const valid = validateProfile(next);
  if (!valid.ok) return valid;
  const actionMessages = {
    building: '营地建筑已修筑完成。',
    research: next.research ? '符文研究已开始推演。' : '符文研究已参悟完成。',
    craft: '已铸成新的预置模块。',
    train: '英雄修为已提升。',
    equip: '英雄装备已锻造强化。',
    recruit: '新英雄已响应召唤加入营地。',
    heal: '英雄伤势已痊愈。',
    selectHero: '已更换出战英雄。',
    idle: profile.idleAt === 0 ? '温室灵脉计时已开启，稍后可前来收获。' : '已收获营地产出。',
    unlock: '新的远行目的地已开启。',
    donate: '已将凭证献予圣所，遗物之力已觉醒。',
    claimGoal: '每日目标奖励已领取。',
  };
  return { ok: true, profile: next, message: actionMessages[type] || '营地整备已完成。' };
}
