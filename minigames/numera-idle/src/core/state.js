/**
 * 初始存档结构（带版本号，便于后续迁移补齐字段）。
 * 账号级长期进度：宝石、解锁世界、成就、统计、超维核心、传承树等级。
 * 当前世界进度：资源、生产者等级、升级、阶段、本世累计、转生货币与次数。
 */
import { WORLDS, ASCENSION_TREE } from "../config/worlds.js";

export const SAVE_VERSION = 1;

export function freshWorldState(worldId) {
  const world = WORLDS.find((w) => w.id === worldId) || WORLDS[0];
  const producers = {};
  for (const p of world.producers) producers[p.id] = 0;
  return {
    worldId,
    resource: { m: 0, e: 0 },       // 当前主资源
    cumThisRun: { m: 0, e: 0 },    // 本世累计产出（转生不清零累计？按设计：累计用于阶段，转生重置）
    producers,
    upgrades: [],
    stageIndex: 0,
    prestigeCurrencies: 0,          // 本世可用转生货币
    lastSeen: Date.now(),
  };
}

export function freshSave() {
  const tree = {};
  for (const n of ASCENSION_TREE) tree[n.id] = 0;
  return {
    version: SAVE_VERSION,
    activeWorld: WORLDS[0].id,
    unlockedWorlds: [WORLDS[0].id],
    gems: 0,
    dimensionCores: 0,
    prestigeCount: 0,
    ascension: tree,
    achievements: {},               // id -> true
    stats: {
      clicks: 0,
      perSecond: 0,
      producerLevels: 0,
      prestiges: 0,
      offlineSeconds: 0,
      events: 0,
      unlockedWorlds: 1,
    },
    worlds: { [WORLDS[0].id]: freshWorldState(WORLDS[0].id) },
    settings: { music: true, sfx: true, reducedMotion: false },
    tutorial: { done: false },
    bootTime: Date.now(),
  };
}

/** 存档迁移：补齐新增字段，旧档可安全升级。 */
export function migrateSave(saved) {
  if (!saved || typeof saved !== "object") return freshSave();
  const base = freshSave();
  const merged = { ...base, ...saved };
  merged.stats = { ...base.stats, ...(saved.stats || {}) };
  merged.settings = { ...base.settings, ...(saved.settings || {}) };
  merged.tutorial = { ...base.tutorial, ...(saved.tutorial || {}) };
  merged.ascension = { ...base.ascension, ...(saved.ascension || {}) };
  merged.worlds = saved.worlds || {};
  for (const w of WORLDS) {
    if (!merged.worlds[w.id]) merged.worlds[w.id] = freshWorldState(w.id);
    else merged.worlds[w.id] = { ...freshWorldState(w.id), ...merged.worlds[w.id] };
  }
  return merged;
}
