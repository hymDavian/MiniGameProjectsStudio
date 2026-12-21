// @ts-check
// Additional opt-in pure regression vectors. Not executed as a module side effect.
import { buildTower, upgradeTower, deployModule, planAuto } from './index.js';
/** @typedef {Record<string, any>} Data */
/** @param {any} condition @param {string} message */
function assert(condition, message) { if (!condition) throw new Error(message); }
function fixture() {
  const towers = ['arrow', 'cannon', 'amp'].map(id => ({ id, levels: [1, 2, 3].map(level => ({
    level, cost: { metal: 10 }, damage: id === 'amp' ? 0 : level * 10, cooldown: 60,
    range: 300, hp: 100 * level, damageType: id === 'amp' ? 'none' : 'physical', flying: false,
    aoeRadius: id === 'cannon' ? 90 : 0, harvestAmp: id === 'amp' ? .25 : 0,
  })) }));
  /** @type {Data} */
  const run = { tick: 0, phase: 'prepare', heroPresent: true, temporary: { metal: 1000 },
    slots: [{ id: 'a', x: 10, y: 10 }, { id: 'b', x: 20, y: 20 }], towers: [], costLedger: [],
    modules: [], stats: { towerBonus: { damage: .1 }, autoLevel: 4 }, modifiers: { towerDamageMul: 3 } };
  return { run, catalog: { towers, balance: { modules: [
    { id: 'pillar', kind: 'amp', slots: 1, cost: { metal: 90, crystal: 40 }, level: 2,
      damage: 0, range: 1920, amp: .15, harvestAmp: 0 },
  ] } } };
}
/** @returns {{ok:true,checks:number}} */
export function runDefenseEdgeChecks() {
  let checks = 0;
  {
    const { run, catalog } = fixture();
    buildTower(run, { slotId: 'a', kind: 'cannon' }, catalog);
    assert(run.towers[0].radius === 90 && run.towers[0].aoeRadius === 90, 'AOE alias');
    buildTower(run, { slotId: 'b', kind: 'amp' }, catalog);
    assert(run.towers[1].harvest === .25 && run.towers[1].harvestAmp === .25, 'harvest alias');
    assert(run.towers[0].damage === 11, 'technology applied once, rogue left to combat');
    checks += 1;
  }
  {
    const { run, catalog } = fixture();
    run.modules.push({ id: 'p', definitionId: 'temple_pillar', state: 'carried' });
    assert(deployModule(run, { slotId: 'a', moduleId: 'p' }, catalog).ok, 'pillar deployment');
    assert(run.towers[0].range === 1920 && run.towers[0].harvest === 0 && run.towers[0].amp === .15, 'pillar specialty');
    assert(upgradeTower(run, { slotId: 'a' }, catalog).ok, 'pillar upgrade');
    assert(run.towers[0].range === 1920 && run.towers[0].harvestAmp === 0, 'pillar retained after upgrade');
    checks += 1;
  }
  {
    const { run, catalog } = fixture();
    buildTower(run, { slotId: 'a', kind: 'arrow' }, catalog);
    run.phase = 'autoWave'; run.heroPresent = false;
    run.stats.autoPermissions = { autoRepair: false, autoUpgrade: false, autoSkill: false, autoHarvest: true };
    run.autoPolicy = { harvest: 'overcap', skillEnemyCount: 1 };
    run.enemies = [{ hp: 100 }];
    const result = planAuto(run, catalog);
    assert(result.ok && run.autoPolicy.harvest === 'overcap', 'independent harvest');
    assert(run.towers[0].level === 1 && !run.autoSkillRequested, 'no unrelated permissions');
    assert(!result.actions.some(action => action.type === 'repair'), 'repair remains locked');
    checks += 1;
  }
  {
    const { run, catalog } = fixture();
    buildTower(run, { slotId: 'a', kind: 'arrow' }, catalog);
    run.costLedger[0].cost.metal = Number.MAX_SAFE_INTEGER;
    const before = JSON.stringify(run);
    assert(!upgradeTower(run, { slotId: 'a' }, catalog).ok && JSON.stringify(run) === before, 'cost overflow rejected atomically');
    checks += 1;
  }
  {
    const { run, catalog } = fixture();
    catalog.towers[0].levels[0].cost.metal = 0;
    const before = JSON.stringify(run);
    assert(!buildTower(run, { slotId: 'a', kind: 'arrow' }, catalog).ok && JSON.stringify(run) === before, 'zero cost rejected');
    checks += 1;
  }
  {
    const { run, catalog } = fixture();
    run.materials = { metal: 9999 };
    const canonical = run.temporary;
    assert(buildTower(run, { slotId: 'a', kind: 'arrow' }, catalog).ok, 'canonical wallet build');
    assert(canonical.metal === 990 && run.materials.metal === 9999, 'temporary wins, no parallel wallet mutation');
    checks += 1;
  }
  return { ok: true, checks };
}
