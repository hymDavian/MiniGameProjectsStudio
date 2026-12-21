// @ts-check
import {
  MATERIAL_KEYS, cargoSettings, compareId, copy, finite, itemId,
  materialValues, materials, moduleSlots, quantity, treasureInfo,
} from './values.js';

/** @typedef {{slots:number, value:number, key:string, kind:string, amount?:number, item?:any}} Option */
/** @typedef {{value:number, keys:string[], choices:Option[]}} Plan */

/** Stable IDs decide equal-value plans, independently of input iteration order.
 * @param {Plan} candidate @param {Plan | undefined} incumbent
 */
function better(candidate, incumbent) {
  if (!incumbent || candidate.value !== incumbent.value) return !incumbent || candidate.value > incumbent.value;
  const length = Math.min(candidate.keys.length, incumbent.keys.length);
  for (let i = 0; i < length; i += 1) {
    const order = compareId(candidate.keys[i], incumbent.keys[i]);
    if (order) return order < 0;
  }
  return candidate.keys.length < incumbent.keys.length;
}

/** Multiple-choice bounded knapsack: exactly one option from each group.
 * @param {Option[][]} groups @param {number} capacity
 * @returns {{used:number, plan:Plan}}
 */
function optimize(groups, capacity) {
  /** @type {(Plan | undefined)[]} */
  let states = Array(capacity + 1);
  states[0] = { value: 0, keys: [], choices: [] };
  for (const group of groups) {
    /** @type {(Plan | undefined)[]} */
    const next = Array(capacity + 1);
    states.forEach((state, used) => {
      if (!state) return;
      for (const option of group) {
        const total = used + option.slots;
        if (total > capacity) continue;
        const selected = option.amount !== 0;
        const candidate = {
          value: state.value + option.value,
          keys: selected ? [...state.keys, option.key].sort(compareId) : state.keys,
          choices: selected ? [...state.choices, option] : state.choices,
        };
        if (better(candidate, next[total])) next[total] = candidate;
      }
    });
    states = next;
  }
  let used = 0;
  /** @type {Plan} */
  let plan = { value: 0, keys: [], choices: [] };
  states.forEach((candidate, slots) => {
    if (candidate && better(candidate, plan)) { plan = candidate; used = slots; }
  });
  return { used, plan };
}

/** @param {any} run */
function reserve(run) {
  const cargo = run.cargo ?? {}, { capacity, stack } = cargoSettings(run);
  const modules = (run.modules ?? []).filter(module => module.state === 'carried')
    .slice().sort((a, b) => compareId(a.id, b.id));
  const moduleUsed = modules.reduce((sum, module) => sum + moduleSlots(run, module), 0);
  const selected = { materials: materials(), treasures: /** @type {any[]} */ ([]), shards: 0 };
  const locked = cargo.locked ?? {}, ids = new Set(cargo.lockedIds ?? []);
  const warnings = /** @type {{id:string, reason:string, slots:number}[]} */ ([]);
  let used = moduleUsed;
  const isLocked = item => item?.locked === true || ids.has(itemId(item, ''))
    || (Array.isArray(locked.treasures) && locked.treasures.includes(itemId(item, '')));
  const treasures = (cargo.treasures ?? []).slice().sort((a, b) => compareId(itemId(a, ''), itemId(b, '')));
  for (const item of treasures.filter(isLocked)) {
    const info = treasureInfo(run, item);
    if (used + info.slots <= capacity) { selected.treasures.push(item); used += info.slots; }
    else warnings.push({ id: info.id, reason: 'LOCKED_NO_SPACE', slots: info.slots });
  }
  const available = materials(cargo.materials);
  for (const key of [...MATERIAL_KEYS].sort(compareId)) {
    const requested = Math.min(available[key], quantity(locked.materials?.[key]));
    const amount = Math.min(requested, Math.max(0, capacity - used) * stack);
    selected.materials[key] = amount;
    used += Math.ceil(amount / stack);
    if (amount < requested) warnings.push({ id: `material:${key}`, reason: 'LOCKED_NO_SPACE', slots: Math.ceil(requested / stack) });
  }
  const requested = Math.min(quantity(cargo.shards), quantity(locked.shards));
  selected.shards = Math.min(requested, Math.max(0, capacity - used));
  used += selected.shards;
  if (selected.shards < requested) warnings.push({ id: 'shard', reason: 'LOCKED_NO_SPACE', slots: requested });
  if (moduleUsed > capacity) warnings.push({ id: 'modules', reason: 'MODULES_EXCEED_CAPACITY', slots: moduleUsed });
  return { capacity, stack, used, modules, selected, treasures, isLocked, warnings };
}

/** @param {any} run @param {ReturnType<typeof reserve>} reserved @returns {Option[][]} */
function groupsFor(run, reserved) {
  const cargo = run.cargo ?? {}, values = materialValues(run);
  const { selected, stack, treasures, isLocked } = reserved;
  const space = Math.max(0, reserved.capacity - reserved.used);
  /** @type {Option[][]} */
  const groups = [];
  for (const key of [...MATERIAL_KEYS].sort(compareId)) {
    const total = materials(cargo.materials)[key], baseline = selected.materials[key];
    const baselineSlots = Math.ceil(baseline / stack);
    const maxSlots = Math.min(space, Math.ceil(total / stack) - baselineSlots);
    const options = /** @type {Option[]} */ ([]);
    for (let slots = 0; slots <= maxSlots; slots += 1) {
      const amount = Math.min(total, (baselineSlots + slots) * stack) - baseline;
      options.push({ kind: key, slots, amount, value: amount * values[key], key: `material:${key}` });
    }
    groups.push(options);
  }
  for (const item of treasures.filter(item => !isLocked(item))) {
    const info = treasureInfo(run, item);
    groups.push([
      { kind: 'treasure', amount: 0, slots: 0, value: 0, key: info.id },
      { kind: 'treasure', item, amount: 1, ...info, key: `treasure:${info.id}` },
    ]);
  }
  const count = Math.min(space, quantity(cargo.shards) - selected.shards);
  const shardValue = Math.max(0, finite(run.catalogBalance?.shardValue, 60));
  groups.push(Array.from({ length: count + 1 }, (_, amount) => ({
    kind: 'shard', amount, slots: amount, value: amount * shardValue, key: 'shard',
  })));
  return groups;
}

/** Produce a detached deterministic loadout without modifying run.
 * Locks: cargo.locked={materials,treasures:[id],shards}, cargo.lockedIds,
 * or treasure.locked. Carried modules always reserve first, then locked cargo.
 * Shards use one slot EACH; blueprints and donation tokens use zero slots.
 * Oversized mandatory modules produce valid=false (never silently disappear).
 * @param {any} run
 */
export function packCargo(run) {
  const cargo = run.cargo ?? {}, reserved = reserve(run);
  const result = optimize(groupsFor(run, reserved), Math.max(0, reserved.capacity - reserved.used));
  const selected = reserved.selected;
  for (const option of result.plan.choices) {
    if (option.kind === 'treasure') selected.treasures.push(option.item);
    else if (option.kind === 'shard') selected.shards += option.amount ?? 0;
    else selected.materials[option.kind] += option.amount ?? 0;
  }
  selected.treasures.sort((a, b) => compareId(itemId(a, ''), itemId(b, '')));
  const leftovers = {
    materials: Object.fromEntries(MATERIAL_KEYS.map(key => [key, materials(cargo.materials)[key] - selected.materials[key]])),
    treasures: reserved.treasures.filter(item => !selected.treasures.includes(item)),
    blueprints: [], shards: quantity(cargo.shards) - selected.shards, tokens: [], modules: [],
  };
  const rejected = /** @type {{id:string, reason:string, quantity:number}[]} */ ([]);
  for (const key of MATERIAL_KEYS) {
    if (leftovers.materials[key]) rejected.push({ id: `material:${key}`, reason: 'CAPACITY_OR_VALUE', quantity: leftovers.materials[key] });
  }
  for (const item of leftovers.treasures) {
    rejected.push({ id: itemId(item, 'treasure'), reason: reserved.isLocked(item) ? 'LOCKED_NO_SPACE' : 'CAPACITY_OR_VALUE', quantity: 1 });
  }
  if (leftovers.shards) rejected.push({ id: 'shard', reason: 'CAPACITY_OR_VALUE', quantity: leftovers.shards });
  const values = materialValues(run);
  const value = MATERIAL_KEYS.reduce((sum, key) => sum + selected.materials[key] * values[key], 0)
    + selected.treasures.reduce((sum, item) => sum + treasureInfo(run, item).value, 0)
    + selected.shards * Math.max(0, finite(run.catalogBalance?.shardValue, 60));
  return copy({
    used: reserved.used + result.used, capacity: reserved.capacity, stack: reserved.stack,
    ...selected, blueprints: cargo.blueprints ?? [], tokens: cargo.tokens ?? [], modules: reserved.modules,
    leftovers, rejected, warnings: reserved.warnings, valid: reserved.used <= reserved.capacity, value,
    shardSlots: 1, tokenSlots: 0,
  });
}
