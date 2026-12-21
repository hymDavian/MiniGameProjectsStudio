// @ts-check
/** Permanent profile transactions. No active run is serialized here. */
import { deriveHome, claimMilestoneShards, normalizeDailyGoals, emptyDailyGoals } from '../systems/home/index.js';
const clone = value => JSON.parse(JSON.stringify(value));
const add = (target, source) => Object.keys(source || {}).forEach(key => {
  target[key] = Math.max(0, Math.floor((target[key] || 0) + (source[key] || 0)));
});

/** @param {any} profile @param {string[]} ids @param {any} daily */
export function departureProfile(profile, ids, daily, capacity=deriveHome(profile).capacity) {
  const next = clone(profile);
  const modules = ids.map(id => next.modules.find(item => item.id === id));
  if (modules.some(item => !item)) return { ok: false, message: '携带的模块已变化，请重新选择。' };
  const sizes = { frost_ring: 2, skycannon: 2, pillar: 1 };
  const used = modules.reduce((sum, item) => sum + (sizes[item.kind] || 2), 0);
  if (used > capacity) return { ok: false, message: '预置模块超过戒指容量。' };
  next.modules = next.modules.filter(item => ids.indexOf(item.id) < 0);
  const hero = next.heroes[next.selectedHero];
  if (!hero) return { ok: false, message: '请先选择已招募的英雄。' };
  if (hero.injury > 0) hero.injury -= 1;
  if (daily) {
    if (next.daily.day === daily.day && next.daily.rift > 0) return { ok: false, message: '今日裂隙已经进入过，明日再来。' };
    next.daily = { ...next.daily, day: daily.day, rift: 1 };
  }
  return { ok: true, profile: next, modules };
}

/** R0: 空手撤离/失败/放弃不刷图鉴发现。只有成功带回实际货物才沉淀本趟遭遇记录。 */
function returnedCargo(quote) {
  const mats = quote.materials || {};
  if (Object.values(mats).some(value => (value || 0) > 0)) return true;
  return (quote.treasures || []).length > 0 || (quote.blueprints || []).length > 0 ||
    (quote.tokens || []).length > 0 || (quote.shards || 0) > 0;
}

/** Apply only a frozen settlement; receipt validation belongs to repository. */
export function settlementProfile(profile, quote, run, trustedDay = null) {
  let next = clone(profile);
  const beforeSeen = (profile.progress?.seen || []).length;
  next.materials = next.materials || {};
  add(next.materials, quote.materials);
  const warehouse = deriveHome(profile).warehouse;
  const overflow = Object.keys(next.materials).reduce((sum,key)=>sum+Math.max(0,next.materials[key]-warehouse),0);
  if (Number.isFinite(warehouse) && overflow > 0) {
    return { ok: false, error: 'WAREHOUSE_OVERFLOW', overflow,
      message: `仓库超出 ${overflow} 单位，结算已保留。请先选择整理方式。` };
  }
  next.treasures = next.treasures || {};
  (quote.treasures || []).forEach(item => {
    const id = typeof item === 'string' ? item : item.id || item.kind;
    next.treasures[id] = (next.treasures[id] || 0) + (item.count || 1);
  });
  next.shards = (next.shards || 0) + (quote.shards || 0);
  (quote.returnedModules || []).forEach(item => {
    if (!next.modules.some(existing => existing.id === item.id)) next.modules.push({id:item.id,kind:item.kind,cost:clone(item.cost)});
  });
  let progress = next.progress;
  progress.runs += 1;
  progress.tutorial = Math.max(progress.tutorial || 0, 1);
  if (quote.reason !== 'extract') progress.firstLoss = true;
  progress.blueprints = Array.from(new Set([...(progress.blueprints || []), ...(quote.blueprints || []).map(item => typeof item === 'string' ? item : item.id)]));
  const persistDiscoveries = quote.reason === 'extract' && returnedCargo(quote);
  const seenSource = persistDiscoveries ? [...(quote.seen || []), ...(run.seen || [])] : [];
  progress.seen = Array.from(new Set([...(progress.seen || []), ...seenSource]));
  progress.affixHistory = [...(progress.affixHistory || []), (run.affixes || []).map(item => typeof item === 'string' ? item : item.id)].slice(-2);
  // 图鉴里程碑首次达标：一次性碎片信物，不占材料仓库、不扩战斗数值。
  const milestone = claimMilestoneShards(next, progress.seen.length);
  next = milestone.profile;
  progress = next.progress;
  // 每日目标进度：按可信日历日对齐，跨天先清空；只记成功撤离趟次、本次图鉴新增与带回材料的趟次。
  const daily = normalizeDailyGoals(next.daily);
  const aligned = typeof trustedDay === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(trustedDay);
  if (aligned && daily.goals.day !== trustedDay) daily.goals = emptyDailyGoals(trustedDay);
  const goals = daily.goals;
  const success = quote.reason === 'extract';
  const seenDelta = Math.max(0, next.progress.seen.length - beforeSeen);
  const harvested = success && Object.values(quote.materials || {}).some(v => (v || 0) > 0);
  goals.progress.runs = Math.max(0, (goals.progress.runs || 0) + (success ? 1 : 0));
  goals.progress.discover = Math.max(0, (goals.progress.discover || 0) + seenDelta);
  goals.progress.harvest = Math.max(0, (goals.progress.harvest || 0) + (harvested ? 1 : 0));
  next.daily = daily;
  progress.donations = progress.donations || {};
  (quote.tokens || []).forEach(item => {
    if (item.type==='recruit' && ['second','third'].includes(item.heroId)) {
      if (!next.heroes[item.heroId]) next.heroes[item.heroId]={level:1,equipment:[0,0,0],injury:0};
      else next.shards += 1;
      return;
    }
    const id = typeof item === 'string' ? item : item.relicId || item.id;
    progress.donations[id] = (progress.donations[id] || 0) + (item.count || 1);
  });
  if (run.heroInjury || quote.injury) {
    const hero = next.heroes[run.hero.id || next.selectedHero];
    if (hero) hero.injury = Math.max(hero.injury, 2);
  }
  return { ok: true, profile: next };
}

/** Make overflow explicit and retain the original quote for repeatable retries. */
export function resolveOverflow(quote, keep, warehouse) {
  const next = clone(quote);
  next.materials = {};
  for (const id of ['crystal', 'herb', 'metal', 'wood']) {
    const amount = Math.max(0, Math.min(Math.floor(keep[id] || 0), quote.materials[id] || 0, warehouse[id] || 0));
    next.materials[id] = amount;
  }
  next.overflowDiscarded = {};
  for (const id of Object.keys(quote.materials || {})) next.overflowDiscarded[id] = (quote.materials[id] || 0) - (next.materials[id] || 0);
  return next;
}
