// @ts-check
import { isRecord, positiveCost, TOWER_KINDS } from './state.js';
/** @typedef {Record<string, any>} Data */

/** Costs are incremental. Cooldown is a simulation tick count.
 * @param {Data} catalog @param {string} kind @param {number} level @returns {Data | undefined} */
export function towerLevel(catalog, kind, level) {
  if (!TOWER_KINDS.includes(kind) || !Number.isInteger(level) || level < 1 || level > 3) return undefined;
  const tower = Array.isArray(catalog?.towers) ? catalog.towers.find(item => item?.id === kind) : undefined;
  return Array.isArray(tower?.levels) ? tower.levels.find(item => item?.level === level) : undefined;
}
const OPTIONAL_NUMBERS = ['slow', 'radius', 'aoeRadius', 'repair', 'harvest', 'harvestAmp', 'amp', 'slowDuration'];
/** @param {Data} config */
function validOptional(config) {
  for (const key of OPTIONAL_NUMBERS) {
    if (config[key] != null && (!Number.isFinite(config[key]) || config[key] < 0)) return false;
  }
  return config.slow == null || config.slow <= 1;
}
/** @param {any} config */
export function validLevel(config) {
  if (!isRecord(config) || !positiveCost(config.cost)) return false;
  return Number.isFinite(config.damage) && config.damage >= 0 && Number.isFinite(config.range) && config.range >= 0
    && Number.isFinite(config.hp) && config.hp > 0 && Number.isSafeInteger(config.cooldown) && config.cooldown > 0
    && typeof config.damageType === 'string' && typeof config.flying === 'boolean' && validOptional(config);
}
/** @param {string} id */
export function moduleKindId(id) {
  return ({ rift_cannon: 'skycannon', temple_pillar: 'pillar' })[id] ?? id;
}
/** @param {Data} catalog @param {string} id @returns {Data | undefined} */
export function moduleDefinition(catalog, id) {
  const canonical = moduleKindId(id);
  const definitions = catalog?.balance?.modules;
  return Array.isArray(definitions) ? definitions.find(item => item && moduleKindId(item.id) === canonical) : undefined;
}
/** @param {any} config */
export function validModule(config) {
  if (!isRecord(config)) return false;
  const kinds = { frost_ring: 'frost', skycannon: 'cannon', pillar: 'amp' };
  if (!Object.prototype.hasOwnProperty.call(kinds, moduleKindId(config.id)) || kinds[moduleKindId(config.id)] !== config.kind
    || !Number.isSafeInteger(config.slots) || config.slots < 1 || !Number.isInteger(config.level)
    || config.level < 1 || config.level > 3 || !positiveCost(config.cost) || !validOptional(config)) return false;
  for (const key of ['damage', 'range']) if (config[key] != null && (!Number.isFinite(config[key]) || config[key] < 0)) return false;
  if (config.hp != null && (!Number.isFinite(config.hp) || config.hp <= 0)) return false;
  if (config.cooldown != null && (!Number.isSafeInteger(config.cooldown) || config.cooldown <= 0)) return false;
  return (config.flying == null || typeof config.flying === 'boolean')
    && (config.damageType == null || typeof config.damageType === 'string');
}
/** @param {any} value @param {number} fallback */
function finite(value, fallback) { return Number.isFinite(value) ? value : fallback; }
/** Permanent towerBonus is additive: 0.1 means +10%. Rogue modifiers and hero
 * auras are exclusively combat/harvest-owned, preventing double multiplication.
 * @param {Data} run @param {string} kind @param {string} stat */
function factor(run, kind, stat) {
  const bonus = run.stats?.towerBonus;
  let addition = 0;
  if (Number.isFinite(bonus)) addition = stat === 'damage' ? bonus : 0;
  else if (isRecord(bonus)) {
    addition = finite(bonus[stat], 0);
    if (stat === 'damage') addition += finite(bonus.all, 0) + finite(bonus[kind], 0);
    if (isRecord(bonus[kind])) addition += finite(bonus[kind][stat], 0);
  }
  return Math.max(stat === 'attackSpeed' ? 0.01 : 0, 1 + addition);
}
/** @param {Data} config */
function normalized(config) {
  return { ...config, radius: config.radius ?? config.aoeRadius ?? 0,
    harvest: config.harvest ?? config.harvestAmp ?? 0, slow: config.slow ?? 0,
    slowDuration: config.slowDuration ?? 120, repair: config.repair ?? 0, amp: config.amp ?? 0 };
}
/** Full module fields define initial values. Upgrades retain specialties until
 * ordinary levels supersede them. Pillar is a damage aura, never a harvest tower.
 * @param {Data} config @param {Data} [module] */
function baseStats(config, module) {
  const base = normalized(config);
  if (!module) return base;
  const special = normalized(module);
  const upgraded = config.level > module.level;
  for (const key of ['damage', 'range', 'hp', 'slow', 'slowDuration', 'radius', 'repair', 'harvest', 'amp']) {
    // Normalized optional defaults must not erase unspecified module fields.
    const alias = key === 'radius' ? 'aoeRadius' : key === 'harvest' ? 'harvestAmp' : key;
    if (module[key] != null || module[alias] != null)
      base[key] = upgraded ? Math.max(base[key] ?? 0, special[key]) : special[key];
  }
  if (module.cooldown != null) base.cooldown = upgraded ? Math.min(base.cooldown, module.cooldown) : module.cooldown;
  if (module.damageType != null) base.damageType = module.damageType;
  if (module.flying != null) base.flying = module.flying;
  if (moduleKindId(module.id) === 'pillar') base.harvest = 0;
  return base;
}
export const TOWER_SPECIALIZATIONS = Object.freeze({
  arrow: [
    {
      id: 'pierce_crossbow',
      name: '穿透弩',
      role: '线列穿透 · 破甲',
      description: '重弩穿透沿线至多 3 名敌人并附带 35% 破甲；单发较慢，对高速单体较弱。',
      damageMul: 1.15,
      cooldownMul: 1.12,
      rangeAdd: 110,
      flying: false,
      aoeRadius: 0
    },
    {
      id: 'rapid_sentry',
      name: '连射哨塔',
      role: '高频 · 对空压制',
      description: '射速大幅提升且额外对空压制；单发伤害较低，受重甲减免明显。',
      damageMul: 0.72,
      cooldownMul: 0.56,
      rangeAdd: -10,
      flying: true,
      aoeRadius: 0
    }
  ],
  frost: [
    {
      id: 'cold_wave',
      name: '寒潮',
      role: '群体减速 · 清群',
      description: '对目标周围 150 范围内所有敌人施加减速与魔法伤害；单体控制较浅。',
      damageMul: 0.9,
      cooldownMul: 1.0,
      rangeAdd: 0,
      slow: 0.42,
      aoeRadius: 150
    },
    {
      id: 'deep_freeze',
      name: '冰封',
      role: '高威胁单体强控',
      description: '针对高威胁目标施加深度减速（最高 75%，精英上限 55%）；无范围扩散。',
      damageMul: 1.25,
      cooldownMul: 1.1,
      rangeAdd: 70,
      slow: 0.75,
      aoeRadius: 0
    }
  ],
  cannon: [
    {
      id: 'armor_breaker',
      name: '碎甲炮',
      role: '重甲克星 · 破甲',
      description: '附带 50% 破甲并削弱目标护甲，伤害提升 25%；溅射半径缩至 70，装填较慢。',
      damageMul: 1.25,
      cooldownMul: 1.15,
      rangeAdd: 20,
      aoeRadius: 70
    },
    {
      id: 'shock_mortar',
      name: '震荡迫击炮',
      role: '广域溅射 · 震荡减速',
      description: '轰击半径扩至 145 并震荡减速敌群 40%；单发伤害降至 80%。',
      damageMul: 0.8,
      cooldownMul: 1.1,
      rangeAdd: 0,
      aoeRadius: 145
    }
  ],
  repair: [
    {
      id: 'steady_repair',
      name: '稳态维修站',
      role: '高额稳修 · 清蚀加固',
      description: '维修效率提升 35% 且自身耐久 +20%；覆盖半径略微收缩 20。',
      repairMul: 1.35,
      hpMul: 1.2,
      rangeAdd: -20
    },
    {
      id: 'emergency_drone',
      name: '抢修枢纽',
      role: '广域救火 · 濒危加倍',
      description: '维修范围扩大 195，对半血以下濒危目标额外 +40% 抢修；常规基础维修降至 80%。',
      repairMul: 0.8,
      hpMul: 1.0,
      rangeAdd: 195
    }
  ],
  amp: [
    {
      id: 'rapid_amp',
      name: '速采共鸣塔',
      role: '极限提速 · 专注采集',
      description: '范围内采集速度增幅提升至 +75%；覆盖半径收缩 40。',
      harvestAmp: 0.75,
      ampAdd: 0,
      rangeAdd: -40
    },
    {
      id: 'wide_amp',
      name: '广域增幅塔',
      role: '广域覆盖 · 火力鼓舞',
      description: '覆盖半径扩大 180 并使圈内防御塔伤害 +12%；采集增幅为 +42%。',
      harvestAmp: 0.42,
      ampAdd: 0.12,
      rangeAdd: 180
    }
  ],
  sorcery: [
    {
      id: 'arcane_smiter',
      name: '秘典重击',
      role: '聚能单体 · 远射程高伤',
      description: '法珠聚能单发重击，伤害 +35%、射程 +50；装填变慢，单发节奏，对成群飞行目标压制较弱。',
      damageMul: 1.35,
      cooldownMul: 1.2,
      rangeAdd: 50,
      flying: true
    },
    {
      id: 'arcane_gatling',
      name: '咒珠连弹',
      role: '高频弹幕 · 对空速射',
      description: '弹幕射速大幅提升、单发伤害降至 70%，射程略缩；高频压制零散飞行目标，单发处理重甲 / 精英偏软。',
      damageMul: 0.7,
      cooldownMul: 0.58,
      rangeAdd: -10,
      flying: true
    }
  ]
});
export function towerSpecializations(kind) {
  return TOWER_SPECIALIZATIONS[kind] || [];
}
export function towerSpecialization(kind, id) {
  return towerSpecializations(kind).find(item => item.id === id);
}
/** Project fresh permanent values, never multiply a previous derived value.
 * @param {Data} run @param {string} kind @param {Data} config @param {Data} [module] @param {Data} [spec] */
export function towerStats(run, kind, config, module, spec) {
  const base = baseStats(config, module);
  const baseHarvest = spec?.harvestAmp != null ? spec.harvestAmp : base.harvest;
  const harvest = baseHarvest * factor(run, kind, 'harvest');
  const radius = (spec?.aoeRadius != null ? spec.aoeRadius : base.radius) * factor(run, kind, 'radius');
  const damage = base.damage * (spec?.damageMul ?? 1) * factor(run, kind, 'damage');
  const cooldown = Math.max(1, Math.round(base.cooldown * (spec?.cooldownMul ?? 1)));
  const range = (base.range + (spec?.rangeAdd ?? 0)) * factor(run, kind, 'range');
  const slow = spec?.slow != null ? spec.slow : base.slow;
  const flying = spec?.flying !== undefined ? spec.flying : base.flying;
  const repair = base.repair * (spec?.repairMul ?? 1) * factor(run, kind, 'repair');
  const amp = (base.amp + (spec?.ampAdd ?? 0)) * factor(run, kind, 'amp');
  return {
    baseDamage: base.damage, baseCooldown: base.cooldown, baseRange: base.range,
    baseHp: base.hp, baseSlow: base.slow, baseRadius: base.radius,
    baseRepair: base.repair, baseHarvest: baseHarvest, baseAmp: base.amp,
    damage,
    maxHp: Math.max(1, Math.round(base.hp * (spec?.hpMul ?? 1) * factor(run, kind, 'hp'))),
    range,
    attackCooldown: Math.max(1, Math.round(cooldown / factor(run, kind, 'attackSpeed'))),
    damageType: base.damageType, flying, slow, slowDuration: base.slowDuration,
    radius, aoeRadius: radius, repair,
    harvest, harvestAmp: harvest, amp,
    ...(spec ? { specialization: spec.id, specializationName: spec.name } : {})
  };
}
/** @param {Data} stats */
export function validStats(stats) {
  return Object.values(stats).every(value => typeof value !== 'number' || Number.isFinite(value));
}
/** @param {Data} run @param {Data} slot @param {string} id @param {string} kind
 * @param {number} level @param {Data} stats */
export function newTower(run, slot, id, kind, level, stats) {
  return { id, kind, level, slotId: slot.id, x: slot.x, y: slot.y, ...stats,
    hp: stats.maxHp, cooldown: 0, hitTick: -1, attackTick: -1, createdTick: run.tick ?? 0 };
}
