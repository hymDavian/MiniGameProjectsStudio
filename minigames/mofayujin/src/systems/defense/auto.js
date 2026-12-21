// @ts-check
import { autoAllowed, commandPermission, paymentCheck, temporaryCost, slots, towers } from './state.js';
import { moduleDefinition, towerLevel, towerStats, validLevel, validModule, validStats } from './tower.js';
import { upgradeForAuto, buildForAuto } from './commands.js';
/** @typedef {Record<string, any>} Data */

const DEFAULT_POLICY = Object.freeze({ repairPriority: 'core', upgradePriority: 'quantity',
  skillEnemyCount: 6, skillCoreRatio: 0.3, harvest: 'full' });
/** Independent boolean permissions take precedence over the legacy integer level.
 * @param {Data} run */
function permissions(run) {
  return { repair: autoAllowed(run, 'autoRepair', 1), upgrade: autoAllowed(run, 'autoUpgrade', 2),
    skill: autoAllowed(run, 'autoSkill', 3), harvest: autoAllowed(run, 'autoHarvest', 4) };
}
/** @param {Data} run @param {ReturnType<typeof permissions>} allowed */
function effectivePolicy(run, allowed) {
  const source = run.autoPolicy ?? {};
  return {
    repairPriority: allowed.repair && ['core', 'collectors', 'towers'].includes(source.repairPriority)
      ? source.repairPriority : DEFAULT_POLICY.repairPriority,
    upgradePriority: allowed.upgrade && ['quantity', 'quality', 'value'].includes(source.upgradePriority)
      ? source.upgradePriority : DEFAULT_POLICY.upgradePriority,
    skillEnemyCount: allowed.skill && Number.isSafeInteger(source.skillEnemyCount) && source.skillEnemyCount > 0
      ? source.skillEnemyCount : DEFAULT_POLICY.skillEnemyCount,
    skillCoreRatio: allowed.skill && Number.isFinite(source.skillCoreRatio) && source.skillCoreRatio >= 0 && source.skillCoreRatio <= 1
      ? source.skillCoreRatio : DEFAULT_POLICY.skillCoreRatio,
    harvest: allowed.harvest && ['full', 'overcap'].includes(source.harvest) ? source.harvest : DEFAULT_POLICY.harvest,
  };
}
/** @param {any} a @param {any} b */
function compareId(a, b) { return String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0; }
/** Relative utility improvement per temporary unit; utility towers use their own
 * repair/harvest/amp improvement, not an addition of DPS to HP or range.
 * @param {Data} tower @param {Data} next @param {Data} cost */
function valueOf(tower, next, cost) {
  const oldDps = (tower.damage ?? 0) / Math.max(1, tower.attackCooldown ?? tower.baseCooldown ?? 1);
  const newDps = next.damage / next.attackCooldown;
  let gain = oldDps > 0 ? Math.max(0, newDps / oldDps - 1) : newDps > 0 ? 1 : 0;
  for (const stat of ['repair', 'harvest', 'amp']) {
    const previous = tower[stat] ?? 0;
    gain += previous > 0 ? Math.max(0, next[stat] / previous - 1) : next[stat] > 0 ? 1 : 0;
  }
  return gain / Math.max(1, Object.values(cost).reduce((sum, amount) => sum + amount, 0));
}
/** Quantity spreads levels, quality finishes high levels, value buys relative gain.
 * The only executable auto economic action is one existing-tower upgrade.
 * @param {Data} run @param {Data} catalog @param {string} priority */
function planUpgrade(run, catalog, priority) {
  const candidates = [];
  for (const tower of towers(run)) {
    if (tower.destroyed || !Number.isFinite(tower.hp) || tower.hp <= 0
      || !Number.isInteger(tower.level) || tower.level < 1 || tower.level >= 3) continue;
    const config = towerLevel(catalog, tower.kind, tower.level + 1);
    if (!validLevel(config)) continue;
    const cost = temporaryCost(config.cost);
    if (!paymentCheck(run, cost).ok) continue;
    const module = tower.moduleDefinitionId ? moduleDefinition(catalog, tower.moduleDefinitionId) : undefined;
    if (tower.moduleId != null && !validModule(module)) continue;
    const stats = towerStats(run, tower.kind, config, module);
    if (validStats(stats)) candidates.push({ tower, value: valueOf(tower, stats, cost) });
  }
  candidates.sort((a, b) => {
    if (priority === 'value' && a.value !== b.value) return b.value - a.value;
    if (a.tower.level !== b.tower.level) return priority === 'quality'
      ? b.tower.level - a.tower.level : a.tower.level - b.tower.level;
    return compareId(a.tower.id, b.tower.id) || compareId(a.tower.slotId, b.tower.slotId);
  });
  for (const candidate of candidates) {
    const result = upgradeForAuto(run, { slotId: candidate.tower.slotId }, catalog);
    if (result.ok) return { type: 'upgrade', slotId: candidate.tower.slotId, towerId: candidate.tower.id,
      level: candidate.tower.level, executed: true };
  }
  return undefined;
}
/** Survival fallback for the hero-absent line: build a basic arrow when the defense
 *  is empty, or a repair tower when there is firepower but no repair. Does not sell
 *  towers, pick optimal slots, or choose specializations — this only prevents the
 *  line from being wiped out while the hero explores.
 * @param {Data} run @param {Data} catalog */
function planBuild(run, catalog) {
  const alive = towers(run).filter(t => t.hp > 0 && !t.destroyed);
  const fire = alive.filter(t => (t.damage ?? 0) > 0);
  const repair = alive.filter(t => t.kind === 'repair');
  let kind;
  if (fire.length === 0 || alive.length < 2) kind = 'arrow';
  else if (repair.length === 0) kind = 'repair';
  else return undefined;
  const slot = slots(run).find(s => !s.locked && s.enabled !== false
    && !alive.some(t => t.slotId === s.id));
  if (!slot) return undefined;
  const config = towerLevel(catalog, kind, 1);
  if (!validLevel(config)) return undefined;
  const cost = temporaryCost(config.cost);
  if (!cost || !paymentCheck(run, cost).ok) return undefined;
  const result = buildForAuto(run, { slotId: slot.id, kind }, catalog);
  if (!result.ok) return undefined;
  return { type: 'build', slotId: slot.id, towerKind: kind, executed: true };
}
/** Only combat consumes this request, using the weakened defense-only spell.
 * No hero active, hero cooldown or hero aura is ever enabled here.
 * @param {Data} run @param {Data} policy */
function shouldRequestSpell(run, policy) {
  const living = Array.isArray(run.enemies)
    ? run.enemies.filter(enemy => enemy && enemy.hp > 0 && !enemy.dead && !enemy.destroyed && !enemy.escaped).length : 0;
  const core = run.core;
  const coreAtRisk = core && Number.isFinite(core.hp) && core.hp > 0 && Number.isFinite(core.maxHp)
    && core.maxHp > 0 && core.hp / core.maxHp <= policy.skillCoreRatio;
  return living >= policy.skillEnemyCount || Boolean(coreAtRisk);
}
/**
 * Called by the run driver during autoWave/auto with hero absent. First call is
 * immediately eligible; later calls require >=60 ticks. Never advances tick/phase.
 * Returns {ok,error?,message?,actions}. Repair/harvest are suggestions consumed by
 * combat/harvest; only one upgrade executes here. Repair efficiency is 0.5, never
 * direct healing. Harvest must still validate stability, rights and collector state.
 * @param {Data} run @param {Data} catalog
 * @returns {{ok:boolean,error?:string,message?:string,actions:Data[]}}
 */
export function planAuto(run, catalog) {
  const permission = commandPermission(run, true);
  if (!permission.ok) return { ...permission, actions: [] };
  if (!Number.isSafeInteger(run.tick) || run.tick < 0)
    return { ok: false, error: 'INVALID_TICK', message: '自动策略需要非负模拟步号', actions: [] };
  const last = run.autoLastPlanTick;
  if (Number.isSafeInteger(last) && last >= 0 && run.tick - last < 60)
    return { ok: true, actions: [] };
  const allowed = permissions(run);
  const policy = effectivePolicy(run, allowed);
  const actions = [];
  run.autoLastPlanTick = run.tick;
  run.autoPolicy = policy;
  if (allowed.repair) actions.push({ type: 'repair', priority: policy.repairPriority, efficiency: 0.5, executed: false });
  if (allowed.upgrade) {
    const upgrade = planUpgrade(run, catalog, policy.upgradePriority);
    if (upgrade) actions.push(upgrade);
    else {
      const build = planBuild(run, catalog);
      if (build) actions.push(build);
    }
  }
  run.autoSkillRequested = allowed.skill && shouldRequestSpell(run, policy);
  if (run.autoSkillRequested) actions.push({ type: 'defenseSkill', weakened: true, executed: false });
  // With harvest research locked, the fixed safe strategy is full, never overcap.
  actions.push({ type: 'harvest', strategy: policy.harvest, requiresEligibilityCheck: true, executed: false });
  return { ok: true, actions };
}
