// @ts-check
// Pure opt-in regression vectors, intentionally NOT executed on import.
// No shell/Node/browser APIs or dependency on another domain's implementation.
import { buildTower, upgradeTower, sellTower, deployModule, planAuto } from './index.js';
/** @typedef {Record<string, any>} Data */
/** @param {any} condition @param {string} label */
function assert(condition, label) { if (!condition) throw new Error(label); }
/** @param {Data} value */
function snapshot(value) { return JSON.stringify(value); }
function fixture() {
  const kinds = ['arrow', 'frost', 'cannon', 'repair', 'amp'];
  const catalog = { towers: kinds.map(id => ({ id, levels: [1, 2, 3].map(level => ({
    level, cost: { metal: 10 * level }, damage: id === 'repair' || id === 'amp' ? 0 : 10 * level,
    cooldown: 60, range: 300, hp: 100 * level, damageType: 'physical', flying: id === 'arrow',
    slow: id === 'frost' ? .35 : 0, radius: id === 'cannon' ? 90 : 0,
    repair: id === 'repair' ? 5 * level : 0, harvest: id === 'amp' ? .25 * level : 0, amp: 0,
  })) })), balance: { sellRate: .5, modules: [
    { id: 'frost_ring', kind: 'frost', slots: 2, cost: { metal: 120, crystal: 60 }, level: 1, slow: .5 },
    { id: 'skycannon', kind: 'cannon', slots: 2, cost: { metal: 180, crystal: 90 }, level: 2, damage: 60 },
    { id: 'pillar', kind: 'amp', slots: 1, cost: { metal: 90, crystal: 40 }, level: 1, amp: .15 },
  ] } };
  /** @type {Data} */
  const run = { tick: 0, phase: 'prepare', heroPresent: true, materials: { metal: 1000, wood: 1000, crystal: 1000 },
    slots: [{ id: 'a', x: 10, y: 20 }, { id: 'b', x: 30, y: 40 }], towers: [], costLedger: [], modules: [],
    stats: { towerBonus: 0, autoLevel: 0 }, modifiers: {}, core: { hp: 100, maxHp: 100 }, enemies: [] };
  return { run, catalog };
}
/** All checks are opt-in. Caller may invoke this from an approved test harness.
 * @returns {{ok:true, checks:number}} */
export function runDefenseChecks() {
  let checks = 0;
  /** @param {string} name @param {()=>void} check */
  function test(name, check) {
    try { check(); checks += 1; } catch (error) { throw new Error(`${name}: ${String(error)}`); }
  }
  test('five kinds expose base values and initial combat timers', () => {
    for (const kind of ['arrow', 'frost', 'cannon', 'repair', 'amp']) {
      const { run, catalog } = fixture();
      assert(buildTower(run, { slotId: 'a', kind }, catalog).ok, kind);
      const tower = run.towers[0];
      assert(tower.level === 1 && tower.x === 10 && tower.y === 20 && tower.hp === tower.maxHp, 'identity/hp');
      assert(tower.cooldown === 0 && tower.hitTick === -1 && tower.attackTick === -1, 'timers');
      assert(tower.baseCooldown === 60 && tower.attackCooldown === 60, 'cooldown units');
    }
  });
  test('all rejecting build paths preserve the entire run', () => {
    const { run, catalog } = fixture();
    for (const payload of [{ slotId: 'missing', kind: 'arrow' }, { slotId: 'a', kind: 'unknown' }]) {
      const before = snapshot(run);
      assert(!buildTower(run, payload, catalog).ok && snapshot(run) === before, 'invalid build atomicity');
    }
    run.materials.metal = 0;
    const before = snapshot(run);
    assert(!buildTower(run, { slotId: 'a', kind: 'arrow' }, catalog).ok && snapshot(run) === before, 'no materials');
  });
  test('rare materials never become temporary construction costs', () => {
    const { run, catalog } = fixture();
    Object.assign(catalog.towers[0].levels[0].cost, { rare_crystal: 1 });
    const before = snapshot(run);
    assert(!buildTower(run, { slotId: 'a', kind: 'arrow' }, catalog).ok && snapshot(run) === before, 'rare cost rejected');
  });
  test('occupied slots cannot double-charge', () => {
    const { run, catalog } = fixture();
    buildTower(run, { slotId: 'a', kind: 'arrow' }, catalog);
    const before = snapshot(run);
    assert(!buildTower(run, { slotId: 'a', kind: 'frost' }, catalog).ok && snapshot(run) === before, 'occupied');
  });
  test('three levels merge costs and preserve damage', () => {
    const { run, catalog } = fixture();
    buildTower(run, { slotId: 'a', kind: 'arrow' }, catalog);
    run.towers[0].hp -= 20;
    assert(upgradeTower(run, { slotId: 'a' }, catalog).ok && run.towers[0].hp === 180, 'upgrade damage preservation');
    assert(upgradeTower(run, { slotId: 'a', specialization: 'pierce_crossbow' }, catalog).ok && run.towers[0].level === 3, 'third level');
    assert(run.costLedger.length === 1 && run.costLedger[0].cost.metal === 60, 'merged costs');
    const before = snapshot(run);
    assert(!upgradeTower(run, { slotId: 'a' }, catalog).ok && snapshot(run) === before, 'max level atomicity');
  });
  test('sell refunds temporary cost once and salvage sees only the remainder', () => {
    const { run, catalog } = fixture();
    buildTower(run, { slotId: 'a', kind: 'arrow' }, catalog);
    upgradeTower(run, { slotId: 'a' }, catalog);
    const row = run.costLedger[0];
    assert(sellTower(run, { slotId: 'a' }, catalog).ok && run.materials.metal === 985, 'sell amount');
    assert(row.refunded.metal === 15 && row.cost.metal - row.refunded.metal === 15 && row.deployed, 'remaining salvage cost');
    const before = snapshot(run);
    assert(!sellTower(run, { slotId: 'a' }, catalog).ok && snapshot(run) === before, 'double sell');
    buildTower(run, { slotId: 'a', kind: 'arrow' }, catalog);
    assert(run.towers[0].id !== row.id, 'historical identity not reused');
  });
  test('module deploy is prepaid and sell does not mint temporary currency', () => {
    const { run, catalog } = fixture();
    run.modules.push({ id: 'instance', definitionId: 'skycannon', state: 'carried' });
    assert(deployModule(run, { slotId: 'a', moduleId: 'instance' }, catalog).ok, 'deploy');
    assert(run.materials.metal === 1000 && run.modules[0].state === 'deployed', 'no temporary spend');
    assert(run.towers[0].damage === 60 && run.towers[0].level === 2, 'module specialty');
    assert(sellTower(run, { slotId: 'a' }, catalog).ok && run.materials.metal === 1000, 'permanent cost not refunded');
    assert(run.modules[0].state === 'scrapped' && run.costLedger[0].deployed, 'one-way lifecycle');
    const before = snapshot(run);
    assert(!deployModule(run, { slotId: 'a', moduleId: 'instance' }, catalog).ok && snapshot(run) === before, 'no reuse');
  });
  test('module upgrades get a distinct temporary ledger and retain module specialty', () => {
    const { run, catalog } = fixture();
    run.modules.push({ id: 'instance', definitionId: 'skycannon', state: 'carried' });
    deployModule(run, { slotId: 'a', moduleId: 'instance' }, catalog);
    assert(upgradeTower(run, { slotId: 'a' }, catalog).ok && run.towers[0].damage === 60, 'upgraded module');
    assert(run.costLedger.length === 2, 'separate cost bases');
    sellTower(run, { slotId: 'a' }, catalog);
    assert(run.materials.metal === 985 && run.costLedger[0].refunded.metal == null, 'only upgrade spend refunds');
  });
  test('all module aliases resolve without granting ownership', () => {
    for (const definitionId of ['frost_ring', 'skycannon', 'pillar', 'rift_cannon', 'temple_pillar']) {
      const { run, catalog } = fixture();
      const before = snapshot(run);
      assert(!deployModule(run, { slotId: 'a', moduleId: definitionId }, catalog).ok && snapshot(run) === before, 'ownership');
      run.modules.push({ id: definitionId, definitionId, state: 'carried' });
      assert(deployModule(run, { slotId: 'a', moduleId: definitionId }, catalog).ok, definitionId);
    }
  });
  test('manual commands reject auto and absence without trusting payload authorization', () => {
    const { run, catalog } = fixture();
    buildTower(run, { slotId: 'a', kind: 'arrow' }, catalog);
    run.phase = 'autoWave'; run.heroPresent = false; run.stats.autoLevel = 4;
    const before = snapshot(run);
    assert(!buildTower(run, { slotId: 'b', kind: 'arrow' }, catalog).ok, 'auto build denied');
    assert(!upgradeTower(run, { slotId: 'a', automatic: true }, catalog).ok, 'payload cannot authorize');
    assert(!sellTower(run, { slotId: 'a' }, catalog).ok, 'auto sell denied');
    assert(!deployModule(run, { slotId: 'b', moduleId: 'pillar' }, catalog).ok, 'auto deploy denied');
    assert(snapshot(run) === before, 'no rejected side effects');
  });
  test('auto upgrades at most once per 60 ticks and never fills empty slots', () => {
    const { run, catalog } = fixture();
    buildTower(run, { slotId: 'a', kind: 'arrow' }, catalog);
    run.phase = 'autoWave'; run.heroPresent = false; run.stats.autoLevel = 4;
    assert(planAuto(run, catalog).ok && run.towers[0].level === 2 && run.towers.length === 1, 'first plan');
    const before = snapshot(run);
    assert(planAuto(run, catalog).actions.length === 0 && snapshot(run) === before, 'same tick idempotence');
    run.tick = 59;
    assert(planAuto(run, catalog).actions.length === 0 && run.towers[0].level === 2, '59 ticks');
    run.tick = 60;
    assert(planAuto(run, catalog).ok && run.towers[0].level === 3 && run.towers.length === 1, '60 ticks');
  });
  test('four research levels gate repair/upgrade/spell/overcap in order', () => {
    for (const autoLevel of [0, 1, 2, 3, 4, 1.5, -1, 5]) {
      const { run, catalog } = fixture();
      buildTower(run, { slotId: 'a', kind: 'arrow' }, catalog);
      run.phase = 'autoWave'; run.heroPresent = false; run.stats.autoLevel = autoLevel;
      run.autoPolicy = { repairPriority: 'towers', upgradePriority: 'quality', skillEnemyCount: 1, skillCoreRatio: .9, harvest: 'overcap' };
      run.enemies = [{ hp: 10 }];
      const result = planAuto(run, catalog);
      const level = Number.isInteger(autoLevel) && autoLevel >= 0 && autoLevel <= 4 ? autoLevel : 0;
      assert(result.actions.some(item => item.type === 'repair') === (level >= 1), 'repair gate');
      assert((run.towers[0].level === 2) === (level >= 2), 'upgrade gate');
      assert(run.autoSkillRequested === (level >= 3), 'spell gate');
      assert((run.autoPolicy.harvest === 'overcap') === (level >= 4), 'harvest gate');
      assert(run.heroPresent === false, 'no hero restoration');
    }
  });
  test('spell uses either threshold and excludes dead enemies', () => {
    const { run, catalog } = fixture();
    run.phase = 'autoWave'; run.heroPresent = false; run.stats.autoLevel = 3;
    run.enemies = Array.from({ length: 6 }, () => ({ hp: 1 }));
    assert(planAuto(run, catalog).ok && run.autoSkillRequested, 'enemy threshold');
    run.tick = 60; run.enemies = [{ hp: 0 }, { hp: 1, dead: true }]; run.core.hp = 30;
    assert(planAuto(run, catalog).ok && run.autoSkillRequested, 'core threshold');
    run.tick = 120; run.core.hp = 31;
    assert(planAuto(run, catalog).ok && !run.autoSkillRequested, 'healthy core and no living enemies');
  });
  return { ok: true, checks };
}
