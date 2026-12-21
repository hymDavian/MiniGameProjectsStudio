// @ts-check
/** Pure discovery registry. Importing/viewing it never discovers content.
 * Catalogs are read-only tables. Cache keys include rooms so attaching the room
 * table after the six-table loader invalidates the earlier registry safely.
 * A discovery is an already-committed fact supplied by the application, not an
 * authorization to execute an action, purchase, encounter or reward.
 */
import { BUILDINGS, HEROES, MODULES, MILESTONE_SHARD_REWARDS } from '../home/definitions.js';
import { LEGACY_ASSETS, legacyCodexKey } from './compatibility.js';

export const CODEX_THRESHOLDS = Object.freeze([10, 25, 45, 70]);
export const CODEX_CATEGORIES = Object.freeze({
  affix: '魔潮词缀', relic: '遗物', enemy: '怪物', incident: '变局',
  roomEvent: '探索事件', chest: '宝箱', merchant: '探索商人', trap: '陷阱',
  treasure: '宝物', blueprint: '图纸', point: '关卡点', hero: '英雄',
  module: '预置模块', building: '营地建筑', tower: '防御塔',
});
/** @typedef {{id:string,key:string,category:string,name:string,assetId:string,description:string,sourceTable:string,sourceId:string,sourceIndex:number,unlock?:any}} CodexEntry */
/** @typedef {{entries:ReadonlyArray<CodexEntry>,byKey:Record<string,CodexEntry>,aliases:Record<string,string>,total:number,categories:ReadonlyArray<any>}} CodexCatalog */
/** @type {WeakMap<object,{refs:any[],registry:CodexCatalog}>} */
const cache = new WeakMap();
/** Enables old rogue signatures unlocked(run,entry) without a global active
 * catalog. Explicit run.codexCatalog/run.catalog takes precedence in support.
 * @type {WeakMap<object,CodexCatalog>} */
const rowCatalog = new WeakMap();
const registries = new WeakSet();
const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
/** @param {any} value @returns {any[]} */
const rows = value => Array.isArray(value) ? value : [];
/** @param {any} row @returns {CodexCatalog|undefined} */
export const codexCatalogForEntry = row => row && typeof row === 'object' ? rowCatalog.get(row) : undefined;

/** Build only from configured objects, never from asset slots or duplicate
 * levels/options. References locate the exact originating config/definition.
 * Missing rooms means room entries are absent, not synthesized.
 * @param {any} catalog @returns {CodexCatalog} */
export function buildCodexCatalog(catalog) {
  if (!catalog || typeof catalog !== 'object') throw new Error('CODEX_CATALOG_REQUIRED');
  if (registries.has(catalog)) return catalog;
  const refs = [catalog.towers, catalog.points, catalog.affixes, catalog.relics, catalog.incidents, catalog.balance, catalog.rooms];
  const previous = cache.get(catalog);
  if (previous && refs.every((ref, index) => previous.refs[index] === ref)) return previous.registry;
  /** @type {CodexEntry[]} */
  const entries = [];
  /** Ordinary objects, not Map or custom prototypes: directly serializable. */
  const byKey = {}, aliases = {};
  const sources = new Set();
  /** @param {string} category @param {any} row @param {string} table @param {number} index @param {string} assetId @param {string} [fallback] @param {string} [id] */
  function add(category, row, table, index, assetId, fallback = '', id = row?.id) {
    if (typeof id !== 'string' || !id || !row || typeof row !== 'object') return;
    const key = `${category}:${id}`;
    if (own(byKey, key) || sources.has(row)) return;
    sources.add(row);
    const entry = { id, key, category, name: row.name || id,
      assetId: row.assetId || row.asset || assetId,
      description: row.description || fallback || row.name || id,
      sourceTable: table, sourceId: id, sourceIndex: index,
      ...(row.unlock ? { unlock: Object.freeze({ ...row.unlock }) } : {}),
    };
    byKey[key] = Object.freeze(entry); entries.push(entry);
  }
  for (const [category, table] of [['affix', 'affixes'], ['relic', 'relics']]) {
    rows(catalog[table]).forEach((row, index) => add(category, row, table, index,
      LEGACY_ASSETS[category][row.id] || 'item_blueprint'));
  }
  rows(catalog.balance?.enemies).forEach((row, index) => add('enemy', row, 'balance.enemies', index,
    `enemy_${row.kind}_body`, `${row.name}：${row.flying ? '飞行' : '地面'}敌人，生命${row.hp}，护甲${Math.round(row.armor * 100)}%。`, row.kind));
  rows(catalog.incidents).forEach((row, index) => add('incident', row, 'incidents', index, 'node_event'));
  const rooms = catalog.rooms;
  for (const [category, table, kind] of [['roomEvent', 'events', 'event'], ['chest', 'chests', 'chest'], ['merchant', 'merchants', 'merchant'], ['trap', 'traps', 'trap']]) {
    rows(rooms?.[table]).forEach((row, index) => add(category, row, `rooms.${table}`, index,
      rooms.assets?.[kind] || `node_${kind}`, `${row.name}：实际进入该探索节点后记录。`));
  }
  // Treasure/blueprint identities are unions of real reward/pool references;
  // duplicate rewards at different nodes still describe one collectible.
  const treasureIds = new Map(), blueprintIds = new Map();
  for (const table of ['events', 'chests', 'merchants', 'traps']) rows(rooms?.[table]).forEach((row, index) => {
    for (const id of rows(row.reward?.treasures)) if (typeof id === 'string' && !treasureIds.has(id)) treasureIds.set(id, { table, index });
    for (const id of [...rows(row.reward?.blueprints), ...rows(row.blueprintPool)]) if (typeof id === 'string' && !blueprintIds.has(id)) blueprintIds.set(id, { table: `rooms.${table}`, index });
  });
  rows(catalog.points).forEach((row, index) => {
    for (const id of rows(row.blueprintPool)) if (typeof id === 'string' && !blueprintIds.has(id)) blueprintIds.set(id, { table: 'points', index });
  });
  for (const [id, ref] of treasureIds) add('treasure', { id, name: id }, `rooms.${ref.table}`, ref.index,
    id, `探索宝物，占${rooms?.treasureSlots?.[id] ?? 1}格；成功带回后记录。`);
  for (const [id, ref] of blueprintIds) add('blueprint', { id, name: id }, ref.table, ref.index,
    rooms?.blueprintAsset || 'item_blueprint', '探索图纸：不占戒指格，成功撤离带回后生效并记录。');
  rows(catalog.points).forEach((row, index) => add('point', row, 'points', index, `env_${row.id}`));
  HEROES.forEach((row, index) => add('hero', row, 'HOME.HEROES', index, row.asset));
  MODULES.forEach((row, index) => add('module', row, 'HOME.MODULES', index, row.asset, `${row.name}：成功制造或部署该预置模块后记录。`));
  BUILDINGS.forEach((row, index) => add('building', row, 'HOME.BUILDINGS', index, row.asset));
  rows(catalog.towers).forEach((row, index) => add('tower', row, 'towers', index, `tower_${row.id}_lv1`));
  for (const entry of entries) if (entry.category === 'affix' || entry.category === 'relic') {
    // A bare ID must be unambiguous; future cross-table collisions are rejected.
    if (!own(aliases, entry.id)) aliases[entry.id] = entry.key;
    else aliases[entry.id] = '';
  }
  const categories = Object.entries(CODEX_CATEGORIES).map(([id, name]) => Object.freeze({ id, name,
    total: entries.filter(entry => entry.category === id).length }));
  const registry = Object.freeze({ entries: Object.freeze(entries), byKey: Object.freeze(byKey),
    aliases: Object.freeze(aliases), total: entries.length, categories: Object.freeze(categories) });
  registries.add(registry); cache.set(catalog, { refs, registry });
  for (const row of [...rows(catalog.affixes), ...rows(catalog.relics)]) if (row && typeof row === 'object') rowCatalog.set(row, registry);
  return registry;
}

/** @param {unknown} value @param {CodexCatalog|null} registry @returns {string|null} */
function canonicalKey(value, registry) {
  if (!registry) return legacyCodexKey(value);
  if (typeof value !== 'string') return null;
  if (own(registry.byKey, value)) return value;
  return own(registry.aliases, value) && registry.aliases[value] ? registry.aliases[value] : null;
}

/** Unknown old records are ignored, never removed. Both supported serializations
 * of one affix/relic count once. Without tables, only bounded legacy IDs count.
 * @param {unknown} seen @param {any} [catalog] @returns {number} */
export function codexCount(seen, catalog) {
  const registry = catalog ? buildCodexCatalog(catalog) : null;
  return knownKeys(seen, registry).size;
}
/** @param {unknown} seen @param {CodexCatalog|null} registry @returns {Set<string>} */
function knownKeys(seen, registry) {
  const keys = new Set();
  for (const value of rows(seen)) { const key = canonicalKey(value, registry); if (key) keys.add(key); }
  return keys;
}
/** Only explicit category+configured ID may create a new record. No bare new
 * IDs, wildcard category, asset/level alias or enumeration side effect.
 * @param {any} catalog @param {unknown} category @param {unknown} id @returns {string|null} */
function discoveryKey(catalog, category, id) {
  if (!catalog || typeof category !== 'string' || !own(CODEX_CATEGORIES, category) || typeof id !== 'string') return null;
  const registry = buildCodexCatalog(catalog), key = `${category}:${id}`;
  return own(registry.byKey, key) ? key : null;
}
/** Mutates only run.seen after validation; invalid/repeated requests are atomic.
 * App calls after an actual successful occurrence, never from a view/list loop.
 * @param {any} run @param {string} category @param {string} id @param {any} catalog
 * @returns {{ok:boolean,key?:string,newlySeen?:boolean}} */
export function discover(run, category, id, catalog) {
  const key = discoveryKey(catalog, category, id);
  if (!key || !run || typeof run !== 'object' || (run.seen !== undefined && !Array.isArray(run.seen))) return { ok: false };
  const registry = buildCodexCatalog(catalog);
  if (rows(run.seen).some(value => canonicalKey(value, registry) === key)) return { ok: true, key, newlySeen: false };
  run.seen = [...rows(run.seen), key];
  return { ok: true, key, newlySeen: true };
}
/** Pure JSON-profile clone for an already successful home transaction/settlement.
 * Preserves unknown old seen records and never writes unlocks, stats or revision.
 * The application still owns validating and committing the whole transaction.
 * @param {any} profile @param {string} category @param {string} id @param {any} catalog @returns {any} */
export function discoverProfile(profile, category, id, catalog) {
  const next = JSON.parse(JSON.stringify(profile));
  const key = discoveryKey(catalog, category, id);
  if (!key || !next?.progress || (next.progress.seen !== undefined && !Array.isArray(next.progress.seen))) return next;
  const holder = { seen: next.progress.seen };
  if (discover(holder, category, id, catalog).newlySeen) next.progress.seen = holder.seen;
  return next;
}

/** Read model used by home; unlock content is derived from the same real rows
 * used by rogue pools, with no second milestone reward table.
 * @param {any} profile @param {any} [catalog] @returns {any} */
export function deriveCodexView(profile, catalog) {
  const registry = catalog ? buildCodexCatalog(catalog) : null;
  const keys = knownKeys(profile?.progress?.seen, registry), count = keys.size;
  const entries = registry ? registry.entries.map(entry => ({ ...entry, discovered: keys.has(entry.key) })) : [];
  const claims = new Set(profile?.progress?.milestoneClaims || []);
  const milestones = CODEX_THRESHOLDS.map(threshold => {
    const content = entries.filter(entry => entry.unlock?.kind === 'codex' && entry.unlock.count === threshold);
    const affixes = content.filter(entry => entry.category === 'affix').map(entry => entry.id);
    const relics = content.filter(entry => entry.category === 'relic').map(entry => entry.id);
    const enabled = content.length > 0;
    const reached = count >= threshold;
    const rewardShards = MILESTONE_SHARD_REWARDS[String(threshold)] || 0;
    const claimed = claims.has(String(threshold));
    return { count: threshold, enabled, reached, unlocked: enabled && reached, claimed, rewardShards,
      affixes, relics, description: enabled ? `下一趟随机池加入：${content.map(entry => entry.name).join('、')}。` : '加载完整配置后显示对应扩池内容。' };
  });
  const categories = registry ? registry.categories.map(category => ({ ...category,
    count: entries.filter(entry => entry.category === category.id && entry.discovered).length,
    entries: entries.filter(entry => entry.category === category.id) })) : [];
  return { count, total: registry?.total ?? 36, entries, categories, milestones,
    reached: milestones.filter(item => item.reached).map(item => item.count),
    nextThreshold: milestones.find(item => !item.reached)?.count ?? null,
    unlockedAffixes: milestones.filter(item => item.unlocked).flatMap(item => item.affixes),
    unlockedRelics: milestones.filter(item => item.unlocked).flatMap(item => item.relics) };
}
