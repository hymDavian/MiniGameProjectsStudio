/**
 * 成就条件引擎 + 徽章墙数据（E7）。
 */
import { ACHIEVEMENTS, ACHIEVEMENT_LIST, BADGES } from '../data/achievements.js';

export { ACHIEVEMENTS, ACHIEVEMENT_LIST, BADGES };

const DIFF_RANK = { normal: 1, nightmare: 2, hell: 3 };

export function ensureProfileAch(profile = {}) {
  const stats = { ...(profile.stats || {}) };
  if (stats.contractsDone == null) stats.contractsDone = 0;
  if (stats.campsCleared == null) stats.campsCleared = 0;
  if (stats.legendaryLooted == null) stats.legendaryLooted = 0;
  if (stats.itemsSold == null) stats.itemsSold = 0;
  if (!stats.cliffChapters || typeof stats.cliffChapters !== 'object') stats.cliffChapters = {};
  if (!stats.challengesDone || typeof stats.challengesDone !== 'object') stats.challengesDone = {};
  if (!stats.noReviveClears || typeof stats.noReviveClears !== 'object') stats.noReviveClears = {};
  return {
    ...profile,
    achievements: { ...(profile.achievements || {}) },
    badges: Array.isArray(profile.badges) ? [...profile.badges] : [],
    equippedBadge: profile.equippedBadge || null,
    bloodSeal: profile.bloodSeal | 0,
    stats,
  };
}

export function bumpStat(profile, key, n = 1) {
  const p = ensureProfileAch(profile);
  p.stats[key] = (p.stats[key] | 0) + (n | 0);
  return p;
}

export function markFlagMap(profile, mapKey, chapter) {
  const p = ensureProfileAch(profile);
  const map = { ...(p.stats[mapKey] || {}) };
  map[String(chapter)] = true;
  p.stats[mapKey] = map;
  return p;
}

function highestRank(profile, chapter) {
  const hc = profile.highestClear || {};
  const id = hc[String(chapter)] || hc[chapter];
  return DIFF_RANK[id] || 0;
}

function progressOf(def, profile) {
  const c = def.condition || {};
  const stats = profile.stats || {};
  if (c.type === 'statAtLeast') {
    return { cur: stats[c.key] | 0, need: c.n | 0 };
  }
  if (c.type === 'challengeAll') {
    const done = stats.challengesDone || {};
    const cur = [1, 2, 3, 4].filter((ch) => done[String(ch)] || done[ch]).length;
    return { cur, need: 4 };
  }
  if (c.type === 'cliffAllChapters') {
    const done = stats.cliffChapters || {};
    const cur = [1, 2, 3, 4].filter((ch) => done[String(ch)] || done[ch]).length;
    return { cur, need: 4 };
  }
  if (c.type === 'allClearMin') {
    const need = DIFF_RANK[c.difficulty] || 1;
    const cur = [1, 2, 3, 4].filter((ch) => highestRank(profile, ch) >= need).length;
    return { cur, need: 4 };
  }
  if (c.type === 'clearChapter' || c.type === 'clearChapterMin' || c.type === 'clearNoRevive' || c.type === 'challengeKill') {
    return { cur: isMet(def, profile) ? 1 : 0, need: 1 };
  }
  return { cur: 0, need: 1 };
}

function isMet(def, profile) {
  const c = def.condition || {};
  const stats = profile.stats || {};
  if (c.type === 'clearChapter') return highestRank(profile, c.chapter) >= 1;
  if (c.type === 'clearChapterMin') {
    return highestRank(profile, c.chapter) >= (DIFF_RANK[c.difficulty] || 1);
  }
  if (c.type === 'allClearMin') {
    const need = DIFF_RANK[c.difficulty] || 1;
    return [1, 2, 3, 4].every((ch) => highestRank(profile, ch) >= need);
  }
  if (c.type === 'challengeKill') {
    const done = stats.challengesDone || {};
    return !!(done[String(c.chapter)] || done[c.chapter]);
  }
  if (c.type === 'challengeAll') {
    const done = stats.challengesDone || {};
    return [1, 2, 3, 4].every((ch) => done[String(ch)] || done[ch]);
  }
  if (c.type === 'clearNoRevive') {
    const done = stats.noReviveClears || {};
    return !!(done[String(c.chapter)] || done[c.chapter]);
  }
  if (c.type === 'statAtLeast') return (stats[c.key] | 0) >= (c.n | 0);
  if (c.type === 'cliffAllChapters') {
    const done = stats.cliffChapters || {};
    return [1, 2, 3, 4].every((ch) => done[String(ch)] || done[ch]);
  }
  return false;
}

function grantRewards(profile, def) {
  const p = ensureProfileAch(profile);
  for (const r of def.rewards || []) {
    if (r.type === 'badge' && r.badgeId) {
      if (!p.badges.includes(r.badgeId)) p.badges.push(r.badgeId);
      if (!p.equippedBadge) p.equippedBadge = r.badgeId;
    }
    if (r.type === 'currency') {
      if (r.id === 'bloodSeal') p.bloodSeal = (p.bloodSeal | 0) + (r.n | 0);
      else if (r.id === 'gold') p._pendingGold = (p._pendingGold | 0) + (r.n | 0);
    }
  }
  return p;
}

/**
 * 扫描未解锁成就；返回 { profile, newly: AchievementDef[] }
 */
export function evaluateAchievements(profile, tickHint = 0) {
  let p = ensureProfileAch(profile);
  const newly = [];
  // 逻辑层禁止墙钟时间戳；用 tick / 递增序号做解锁戳
  let stamp = (tickHint | 0) || ((p._achSeq | 0) + 1);
  for (const def of ACHIEVEMENT_LIST) {
    const row = p.achievements[def.id];
    if (row?.unlockedAt) continue;
    const prog = progressOf(def, p);
    p.achievements[def.id] = {
      ...(row || {}),
      progress: prog.cur,
      need: prog.need,
    };
    if (!isMet(def, p)) continue;
    stamp += 1;
    p._achSeq = stamp;
    p.achievements[def.id] = {
      unlockedAt: stamp,
      progress: prog.need,
      need: prog.need,
      claimed: true,
    };
    p = grantRewards(p, def);
    newly.push(def);
  }
  return { profile: p, newly };
}

export function badgeMeta(badgeId) {
  return BADGES[badgeId] || { id: badgeId, title: badgeId, glyph: '◇', tint: '#c9a45a' };
}

export function wallRows(profile) {
  const p = ensureProfileAch(profile);
  return ACHIEVEMENT_LIST.map((def) => {
    const row = p.achievements[def.id] || {};
    const unlocked = !!row.unlockedAt;
    const prog = progressOf(def, p);
    const badgeId = (def.rewards || []).find((r) => r.type === 'badge')?.badgeId;
    const badge = badgeId ? badgeMeta(badgeId) : null;
    return {
      id: def.id,
      category: def.category,
      title: unlocked || !def.hidden ? def.title : '???',
      desc: unlocked || !def.hidden ? def.desc : '隐藏功绩 — 达成后揭晓',
      hidden: !!def.hidden,
      unlocked,
      progress: prog.cur,
      need: prog.need,
      badge,
      equipped: p.equippedBadge === badgeId,
    };
  });
}

export function equipBadge(profile, badgeId) {
  const p = ensureProfileAch(profile);
  if (!badgeId || !p.badges.includes(badgeId)) return p;
  p.equippedBadge = badgeId;
  return p;
}
