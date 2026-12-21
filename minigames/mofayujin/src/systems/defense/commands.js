// @ts-check
import {
  autoAllowed, commandPermission, emptySlot, ledger, modules, nextTowerId, pay,
  paymentCheck, recordCheck, recordTemporaryCost, reject, slots, temporaryCost,
  TEMP_RESOURCES, towers, validId, wallet,
} from './state.js';
import {
  moduleDefinition, newTower, towerLevel, towerStats, towerSpecializations, towerSpecialization, validLevel, validModule, validStats,
} from './tower.js';
/** @typedef {Record<string, any>} Data */
/** @typedef {{ok:boolean, error?:string, message?:string}} CommandResult */

/** @param {Data} run @param {{slotId: string|number, kind:string}} payload @param {Data} catalog
 * @returns {CommandResult} */
export function buildTower(run, payload, catalog) {
  return applyBuild(run, payload, catalog, false);
}
/** Directory-private planner entry: automatic construction under hero-absent defense.
 * Mirrors buildTower validation but uses the automatic permission gate. */
export function buildForAuto(run, payload, catalog) {
  if (!autoAllowed(run, 'autoUpgrade', 2)) return reject('AUTO_LOCKED', '自动升级科技未解锁');
  return applyBuild(run, payload, catalog, true);
}
/** @param {Data} run @param {{slotId: string|number, kind:string}} payload @param {Data} catalog @param {boolean} automatic */
function applyBuild(run, payload, catalog, automatic) {
  const permission = commandPermission(run, automatic);
  if (!permission.ok) return permission;
  const target = emptySlot(run, payload?.slotId, payload?.x, payload?.y);
  if (!target.ok) return target;
  const config = towerLevel(catalog, payload?.kind, 1);
  if (!validLevel(config)) return reject('INVALID_TOWER_CONFIG', '塔种或一级配置不合法');
  const cost = temporaryCost(config.cost);
  const payment = paymentCheck(run, cost);
  if (!payment.ok) return payment;
  const stats = towerStats(run, payload.kind, config);
  if (!validStats(stats)) return reject('INVALID_TOWER_CONFIG', '塔属性计算溢出');
  const identity = nextTowerId(run, target.slot.id);
  if (!identity) return reject('ID_EXHAUSTED', '塔位编号超出安全范围');
  const tower = newTower(run, target.slot, identity.id, payload.kind, 1, stats);
  pay(run, cost);
  if (!run.towers) run.towers = [];
  run.towers.push(tower);
  if (target.slot.dynamic && Array.isArray(run.slots) && !run.slots.some(s => s.id === target.slot.id)) {
    run.slots.push(target.slot);
  }
  run.defenseSeq = identity.seq;
  recordTemporaryCost(run, tower.id, cost);
  return { ok: true };
}
/** @param {Data} run @param {{slotId: string|number}} payload @param {Data} catalog
 * @returns {CommandResult} */
export function upgradeTower(run, payload, catalog) {
  return applyUpgrade(run, payload, catalog, false);
}
/** Directory-private planner entry, not exported by index. No public payload flag
 * can authorize auto actions. Automatic upgrades still validate resources and life.
 * @param {Data} run @param {{slotId: string|number}} payload @param {Data} catalog */
export function upgradeForAuto(run, payload, catalog) {
  if (!autoAllowed(run, 'autoUpgrade', 2)) return reject('AUTO_LOCKED', '自动升级科技未解锁');
  return applyUpgrade(run, payload, catalog, true);
}
/** @param {Data} run @param {{slotId: string|number}} payload @param {Data} catalog @param {boolean} automatic */
function applyUpgrade(run, payload, catalog, automatic) {
  const permission = commandPermission(run, automatic);
  if (!permission.ok) return permission;
  const tower = towers(run).find(item => validId(payload?.slotId) && item.slotId === payload.slotId);
  if (!tower) return reject('TOWER_NOT_FOUND', '塔位没有可升级的塔');
  if (!Number.isFinite(tower.hp) || tower.hp <= 0 || tower.destroyed) return reject('TOWER_DESTROYED', '已毁塔不能升级');
  if (!Number.isInteger(tower.level) || tower.level < 1) return reject('INVALID_TOWER', '塔等级不合法');
  if (tower.level >= 3) return reject('MAX_LEVEL', '塔已满三级');
  const config = towerLevel(catalog, tower.kind, tower.level + 1);
  if (!validLevel(config)) return reject('INVALID_TOWER_CONFIG', '升级配置不合法');
  const cost = temporaryCost(config.cost);
  const payment = paymentCheck(run, cost);
  if (!payment.ok) return payment;
  const accounting = recordCheck(run, tower, cost);
  if (!accounting.ok) return accounting;
  const module = tower.moduleDefinitionId ? moduleDefinition(catalog, tower.moduleDefinitionId) : undefined;
  if (tower.moduleId != null && !validModule(module)) return reject('INVALID_MODULE_CONFIG', '模块升级缺少原始配置');
  const specs = towerSpecializations(tower.kind);
  let spec;
  const specEligible = tower.level + 1 === 3 && specs.length > 0 && tower.moduleId == null;
  if (tower.moduleId != null && payload?.specialization) {
    return reject('INVALID_SPECIALIZATION', '预置模块塔保留既有形态，不能领取专精分支');
  }
  if (payload?.specialization && !specEligible) {
    return reject('INVALID_SPECIALIZATION', '专精仅在升至三级时于两条互斥路线中选择');
  }
  if (specEligible) {
    if (!automatic && !payload?.specialization) {
      return reject('SPECIALIZATION_REQUIRED', '升至三级需先选择一条专精路线');
    }
    const specId = payload?.specialization || specs[0].id;
    spec = towerSpecialization(tower.kind, specId);
    if (!spec) return reject('INVALID_SPECIALIZATION', '未找到合法的塔专精路线');
  } else if (payload?.specialization && tower.specialization && payload.specialization !== tower.specialization) {
    return reject('SPECIALIZATION_LOCKED', '专精路线已选定，不能双取');
  }
  const stats = towerStats(run, tower.kind, config, module, spec);
  if (!validStats(stats) || !Number.isFinite(tower.maxHp) || tower.maxHp <= 0)
    return reject('INVALID_TOWER', '塔属性不合法');
  // Preserve damage, rather than silently healing all damage on every upgrade.
  const damageTaken = Math.max(0, tower.maxHp - tower.hp);
  pay(run, cost);
  Object.assign(tower, stats, { level: config.level, hp: Math.max(1, stats.maxHp - damageTaken) });
  recordTemporaryCost(run, tower.id, cost);
  return { ok: true };
}
/** @param {Data} run @param {{slotId: string|number}} payload @param {Data} catalog
 * @returns {CommandResult} */
export function sellTower(run, payload, catalog) {
  const permission = commandPermission(run);
  if (!permission.ok) return permission;
  const tower = towers(run).find(item => validId(payload?.slotId) && item.slotId === payload.slotId);
  if (!tower) return reject('TOWER_NOT_FOUND', '塔位没有可拆除的塔');
  if (!Number.isFinite(tower.hp) || tower.hp <= 0 || tower.destroyed) return reject('TOWER_DESTROYED', '已毁塔不能拆返');
  const accounting = recordCheck(run, tower);
  if (!accounting.ok) return accounting;
  const rate = catalog?.balance?.sellRefund ?? 0.5;
  if (!Number.isFinite(rate) || rate < 0 || rate > 1) return reject('INVALID_SELL_RATE', '拆返比例不合法');
  const rows = ledger(run).filter(row => row.id === tower.id || row.towerId === tower.id);
  if (!rows.length) return reject('INVALID_LEDGER', '缺少用料账册，不能估算拆返');
  const payment = paymentCheck(run, {});
  if (!payment.ok) return payment;
  const refunds = rows.map(row => {
    const amount = {};
    for (const key of TEMP_RESOURCES) {
      // Module manufacture costs are permanent investment, never temporary currency.
      amount[key] = row.costType === 'module' ? 0 : Math.floor(((row.cost[key] ?? 0) - (row.refunded?.[key] ?? 0)) * rate);
    }
    return { row, amount };
  });
  const money = wallet(run);
  for (const key of TEMP_RESOURCES) {
    const total = refunds.reduce((sum, entry) => sum + entry.amount[key], 0);
    if (!Number.isSafeInteger(total + (money[key] ?? 0))) return reject('INVALID_WALLET', '拆返将超出材料整数范围');
  }
  const module = tower.moduleId != null ? modules(run).find(item => item.id === tower.moduleId) : undefined;
  if (tower.moduleId != null && (!module || module.state !== 'deployed')) return reject('INVALID_MODULE_STATE', '模块部署状态不一致');
  for (const { row, amount } of refunds) {
    if (!row.refunded) row.refunded = {};
    for (const key of TEMP_RESOURCES) if (amount[key]) {
      money[key] = (money[key] ?? 0) + amount[key];
      row.refunded[key] = (row.refunded[key] ?? 0) + amount[key];
    }
    row.sold = true; // Keep deployed=true: unrefunded cost remains salvage-eligible.
  }
  run.towers.splice(run.towers.indexOf(tower), 1);
  const slot = slots(run).find(item => item.id === tower.slotId);
  if (slot?.towerId === tower.id) slot.towerId = null;
  if (slot?.tower === tower.id || slot?.tower === tower) slot.tower = null;
  if (module) module.state = 'scrapped';
  return { ok: true };
}
/** Deploy a carried instance, not a free copy of a catalog definition. Aliases
 * rift_cannon/skycannon and temple_pillar/pillar resolve to the same definition.
 * @param {Data} run @param {{slotId: string|number,moduleId:string}} payload @param {Data} catalog
 * @returns {CommandResult} */
export function deployModule(run, payload, catalog) {
  const permission = commandPermission(run);
  if (!permission.ok) return permission;
  const target = emptySlot(run, payload?.slotId, payload?.x, payload?.y);
  if (!target.ok) return target;
  if (!validId(payload?.moduleId)) return reject('MODULE_NOT_FOUND', '模块标识不合法');
  const instance = modules(run).find(item => item.id === payload.moduleId);
  if (!instance) return reject('MODULE_NOT_FOUND', '没有携带该模块');
  if (instance.state !== 'carried') return reject('MODULE_NOT_CARRIED', '模块已部署或已报废');
  const definition = [instance.definitionId, instance.moduleId, instance.typeId, instance.type, instance.kind, instance.id]
    .filter(id => typeof id === 'string').map(id => moduleDefinition(catalog, id)).find(Boolean);
  if (!validModule(definition)) return reject('INVALID_MODULE_CONFIG', '模块配置不合法');
  const config = towerLevel(catalog, definition.kind, definition.level);
  if (!validLevel(config)) return reject('INVALID_TOWER_CONFIG', '模块对应的塔等级配置不合法');
  if (ledger(run).some(row => row.id === `module:${String(instance.id)}` || row.moduleId === instance.id))
    return reject('MODULE_ALREADY_USED', '模块已部署，不能重复消耗');
  const stats = towerStats(run, definition.kind, config, definition);
  if (!validStats(stats)) return reject('INVALID_TOWER_CONFIG', '塔属性计算溢出');
  const identity = nextTowerId(run, target.slot.id);
  if (!identity) return reject('ID_EXHAUSTED', '塔位编号超出安全范围');
  const tower = newTower(run, target.slot, identity.id, definition.kind, definition.level, stats);
  Object.assign(tower, { moduleId: instance.id, moduleDefinitionId: definition.id });
  if (!run.towers) run.towers = [];
  run.towers.push(tower);
  if (target.slot.dynamic && Array.isArray(run.slots) && !run.slots.some(s => s.id === target.slot.id)) {
    run.slots.push(target.slot);
  }
  run.defenseSeq = identity.seq;
  if (!run.costLedger) run.costLedger = [];
  run.costLedger.push({ id: `module:${String(instance.id)}`, towerId: tower.id, moduleId: instance.id,
    cost: { ...definition.cost }, refunded: {}, deployed: true, costType: 'module' });
  instance.state = 'deployed';
  instance.towerId = tower.id;
  instance.slotId = tower.slotId;
  return { ok: true };
}
