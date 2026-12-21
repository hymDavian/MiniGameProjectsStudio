// @ts-check
/**
 * Defense public API — pure, synchronous, deterministic JavaScript ESM.
 *
 * buildTower(run, {slotId, kind}, catalog)
 * upgradeTower(run, {slotId}, catalog)
 * sellTower(run, {slotId}, catalog)
 * deployModule(run, {slotId, moduleId}, catalog)
 *   -> {ok:boolean, error?:string, message?:string}
 * planAuto(run, catalog)
 *   -> {ok:boolean, error?:string, message?:string, actions:Array<object>}
 *
 * Commands mutate run on success. A rejection does not spend resources, consume
 * a module, increment IDs or alter towers/ledgers. The driver owns epochs,
 * transitions, pausing and terminal resolution. Defense additionally gates hand
 * commands to prepare/defense/choice with hero present and layout unfrozen.
 * Public payloads cannot authorize automatic upgrades. Only planAuto can upgrade
 * during autoWave/auto while heroPresent=false; it cannot create or move towers.
 *
 * Run slice:
 *   tick, phase, heroPresent, layoutFrozen?, terminalLocked?
 *   slots: [{id,x,y,locked?,blocked?,enabled?,open?,available?}]
 *   towers: [{id,kind,level,slotId,x,y,hp,maxHp,cooldown,hitTick,attackTick,...}]
 *   temporary: {metal,wood,crystal}
 *   modules: [{id,definitionId,state:'carried'|'deployed'|'scrapped'}]
 *   costLedger: [{id,towerId,cost,refunded,deployed:true,costType,moduleId?}]
 *   stats: {towerBonus?:number|object,autoLevel?:0|1|2|3|4,
 *           autoPermissions?:{autoRepair:boolean,autoUpgrade:boolean,
 *                             autoSkill:boolean,autoHarvest:boolean}}
 *   core?: {hp,maxHp}, enemies?: [{hp,dead?,destroyed?,escaped?}]
 *   autoPolicy?: {repairPriority,upgradePriority,skillEnemyCount,skillCoreRatio,harvest}
 *
 * Canonical wallet is run.temporary. Legacy materials/tempMaterials/temp are
 * fallback aliases only, mutated in place; no copied or parallel wallet is made.
 * Slot aliases: towerSlots, map.towerSlots, map.slots. Module definition aliases:
 * moduleId, typeId, type, kind; instance id equal to definition id also works.
 * Ownership must be in run; catalog presence alone never grants a module.
 * Formal IDs: frost_ring/skycannon/pillar; rift_cannon/temple_pillar are aliases.
 *
 * Catalog: towers[{id,levels:[{level,cost,damage,cooldown,range,hp,damageType,
 * flying,slow?,radius?,repair?,harvest?,amp?}]}], balance.modules[{id,kind,
 * slots,cost,level,damage?,slow?,amp?,range?,aoeRadius?,harvestAmp?,...}],
 * balance.sellRate? (default .5). radius/aoeRadius and harvest/harvestAmp map to
 * the same public values. All level costs are incremental, strictly positive,
 * nonnegative safe-integer metal/wood/crystal only. Rare cost keys reject.
 * Module manufacture is prepaid: deployment spends no temporary resources.
 *
 * Tower units come from catalog. cooldown is remaining attack time (initial 0);
 * attackCooldown is interval in simulation ticks. base* retains catalog/module
 * values. Tower fields include permanent towerBonus exactly once; a number means
 * additive damage ratio (0.1 = +10%), an object accepts all/per-kind damage and
 * per-stat ratios. Rogue modifiers and live hero auras are not baked into towers;
 * combat/harvest own these dynamic effects. Full module stats apply initially,
 * upgrades retain specialties until ordinary levels supersede them. Pillar has
 * amp and global module range but zero harvest. Upgrade preserves existing
 * damage and remaining cooldown/hit/attack timers.
 *
 * Ledger: temporary build and upgrades merge into tower.id, costType=temporary.
 * Module permanent cost has its own module:<instanceId> row, costType=module.
 * Sell refunds floor(unrefunded temporary cost * sellRate), updates refunded,
 * removes the tower and marks its module scrapped, never carried. Historical
 * deployed rows remain for settlement. Salvage must use cost-refunded for BOTH
 * cost types, including sold/destroyed towers; it must not repay original cost.
 *
 * First planAuto is eligible immediately, then at intervals >=60 ticks. Repeated
 * calls within the window return actions=[] without further effects. autoLevel
 * sequentially gates repair/upgrade/defense-spell/harvest at 1/2/3/4. When
 * autoPermissions exists its independent exact booleans override the level;
 * absent/false flags do not inherit permissions from unrelated research.
 * Effective policy is normalized to run.autoPolicy; locked choices use defaults:
 * core, quantity, 6 enemies, .3 core ratio, full harvest.
 *
 * At most one affordable existing tower upgrades per plan. Quantity distributes
 * levels (never builds); quality finishes high levels; value ranks relative gain
 * per temporary unit. Repair is a suggestion {priority,efficiency:.5} for combat
 * repair towers to execute with target/range checks. Harvest suggestions require
 * harvest's own eligibility checks; defense neither closes collectors nor grants
 * overcap rights. Spell uses OR thresholds, sets only autoSkillRequested; combat
 * must consume it while hero absent and enforce the weakened defense spell's
 * own cooldown. Hero skills, hero cooldowns and hero auras are never touched.
 *
 * Stable errors: INVALID_RUN, RUN_FINISHED, INVALID_PHASE, LAYOUT_FROZEN,
 * AUTO_NOT_ACTIVE, AUTO_LOCKED, INVALID_TICK, INVALID_SLOT, SLOT_LOCKED,
 * SLOT_OCCUPIED, TOWER_NOT_FOUND, TOWER_DESTROYED, INVALID_TOWER, MAX_LEVEL,
 * INVALID_TOWER_CONFIG, INVALID_WALLET, INSUFFICIENT_MATERIALS, INVALID_LEDGER,
 * INVALID_SELL_RATE, MODULE_NOT_FOUND, MODULE_NOT_CARRIED, MODULE_ALREADY_USED,
 * INVALID_MODULE_STATE, INVALID_MODULE_CONFIG, ID_EXHAUSTED.
 */
export { buildTower, upgradeTower, sellTower, deployModule } from './commands.js';
export { planAuto } from './auto.js';
