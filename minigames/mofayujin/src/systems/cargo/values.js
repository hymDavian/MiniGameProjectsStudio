// @ts-check
/** Material quantities are integers; rates are fractions (0.15) or percentages (15). */
export const MATERIAL_KEYS = Object.freeze(['metal', 'wood', 'herb', 'crystal']);

/** @param {any} value @param {number} [fallback] */
export function quantity(value, fallback = 0) {
  return Number.isSafeInteger(value) && value >= 0 ? value : fallback;
}

/** @param {any} value @param {number} [fallback] */
export function finite(value, fallback = 0) {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** @param {any} value */
export function rate(value) {
  const number = finite(value);
  return Math.max(0, number > 1 ? number / 100 : number);
}

/** @param {any} [source] @returns {Record<string, number>} */
export function materials(source = {}) {
  return Object.fromEntries(MATERIAL_KEYS.map(key => [key, quantity(source?.[key])]));
}

/** Basis-point precision; integer decomposition avoids unsafe intermediate products.
 * @param {number} amount @param {number} proportion
 */
export function floorRate(amount, proportion) {
  const bps = Math.round(Math.max(0, Math.min(1, proportion)) * 10000);
  return Math.floor(amount / 10000) * bps + Math.floor((amount % 10000) * bps / 10000);
}

/** @param {any} a @param {any} b */
export function compareId(a, b) {
  const left = String(a), right = String(b);
  return left < right ? -1 : left > right ? 1 : 0;
}

/** Clone domain JSON values so a quote never aliases mutable cargo/profile data.
 * @param {any} value @returns {any}
 */
export function copy(value) {
  if (Array.isArray(value)) return value.map(copy);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.keys(value).sort(compareId).map(key => [key, copy(value[key])]));
}

/** @param {any} value @returns {any} */
export function freeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}

/** @param {any} collection @param {string} id */
export function definition(collection, id) {
  return Array.isArray(collection)
    ? collection.find(item => item.id === id || item.kind === id)
    : collection?.[id];
}

/** @param {any} item @param {string} fallback */
export function itemId(item, fallback) {
  return String(typeof item === 'string' ? item : item?.id ?? item?.kind ?? fallback);
}

/** @param {any} run */
export function cargoSettings(run) {
  const stats = run.stats ?? {}, modifiers = run.modifiers ?? {};
  const capacity = Math.max(0, Math.floor(finite(stats.capacity, 6) + finite(modifiers.capacity)));
  const requested = finite(stats.stack, 20);
  return { capacity, stack: requested >= 32 ? 32 : requested >= 26 ? 26 : 20 };
}

/** @param {any} run @param {any} module */
export function moduleSlots(run, module) {
  const config = definition(run.catalogBalance?.modules, module.kind);
  const fallback = module.kind === 'pillar' ? 1 : 2;
  return Math.max(1, quantity(module.slots, quantity(config?.slots, fallback)));
}

/** @param {any} run @param {any} treasure */
export function treasureInfo(run, treasure) {
  const id = itemId(treasure, 'treasure');
  const config = definition(run.catalogBalance?.treasures, treasure?.kind ?? id);
  return {
    id,
    slots: Math.max(1, Math.min(2, quantity(treasure?.slots, quantity(config?.slots, 1)))),
    value: Math.max(0, finite(treasure?.value, finite(config?.value, 60))),
  };
}

/** @param {any} run */
export function materialValues(run) {
  const configured = run.catalogBalance?.materialValues ?? {};
  return Object.fromEntries(MATERIAL_KEYS.map(key => [key, Math.max(0, finite(configured[key], 1))]));
}
