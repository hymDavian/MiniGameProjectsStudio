/**
 * 多周目难度（实例级进章）。
 * 数据真源：data/difficulty.json（物编「难度」页签）；本文件只放规则。
 * 区域等级驱动怪强度与掉落 ilvl；解锁链路由 unlock.requires + unlock.chapter 描述。
 */
import { difficulty as DIFF } from '../data/gameData.js';

export const DIFF_ORDER = DIFF.order || ['normal'];

export const DIFFICULTIES = DIFF.difficulties || {
  normal: { id: 'normal', name: '血契·初息', short: '初息', torch: 1 },
};

/** 章基准区域等级（1→4） */
export const AREA_LEVEL = DIFF.areaLevel || { normal: { 1: 5, 2: 12, 3: 20, 4: 28 } };

export const SCALING = DIFF.scaling || {
  normal: {
    hp: 1, atk: 1, xp: 1, gold: 1,
    tcBonus: 0, mf: 0, fatigueStacks: 0,
    campCdMul: 1, eliteBonus: 0,
  },
};

export function normalizeDifficulty(id) {
  if (id && DIFFICULTIES[id]) return id;
  return 'normal';
}

/**
 * 难度专属机制：`difficulty.mechanics[id]`，物编「难度」页可改。
 * 目前支持两种，都是数据开关，缺省即关闭：
 *   eliteBlast  { radius, maxHpPct }                        精英/头目死亡爆裂，伤范围内英雄
 *   burnOnHit   { stacks, max, dpsPct, duration, tickEvery } 被怪命中叠灼烧，逐跳掉血
 */
export function mechanicsOf(id) {
  const key = normalizeDifficulty(id);
  return (DIFF.mechanics && DIFF.mechanics[key]) || {};
}

export function rankOf(id) {
  const i = DIFF_ORDER.indexOf(normalizeDifficulty(id));
  return i < 0 ? 0 : i;
}

export function scalingOf(id) {
  return SCALING[normalizeDifficulty(id)] || SCALING.normal;
}

export function areaLevel(difficulty, chapter) {
  const table = AREA_LEVEL[normalizeDifficulty(difficulty)] || AREA_LEVEL.normal;
  const ch = typeof chapter === 'number' ? chapter : 1;
  return table[ch] || table[1] || 5;
}

export function monsterLevel(difficulty, chapter, { elite = false, boss = false } = {}) {
  const base = areaLevel(difficulty, chapter);
  const sc = scalingOf(difficulty);
  let bonus = 0;
  if (boss) bonus += sc.eliteBonus + 2;
  else if (elite) bonus += sc.eliteBonus;
  return base + bonus;
}

export function ensureProfileDiff(profile = {}) {
  const unlocked = Array.isArray(profile.unlockedDifficulties) && profile.unlockedDifficulties.length
    ? [...new Set(profile.unlockedDifficulties.map(normalizeDifficulty))]
    : ['normal'];
  if (!unlocked.includes('normal')) unlocked.unshift('normal');
  return {
    unlockedDifficulties: unlocked,
    highestClear: { ...(profile.highestClear || {}) },
  };
}

export function isDifficultyUnlocked(id, profile) {
  const d = normalizeDifficulty(id);
  if (d === 'normal') return true;
  const { unlockedDifficulties } = ensureProfileDiff(profile);
  return unlockedDifficulties.includes(d);
}

/**
 * 某章在难度 D 首通后更新 highestClear，并按权威规则解锁更高难度。
 * @returns {{ profilePatch, newlyUnlocked: string[], toast: string|null }}
 */
export function recordChapterClear(profile, chapter, difficulty) {
  const d = normalizeDifficulty(difficulty);
  const patch = ensureProfileDiff(profile);
  const chKey = String(chapter);
  const prev = patch.highestClear[chKey] || patch.highestClear[chapter];
  if (!prev || rankOf(d) > rankOf(prev)) {
    patch.highestClear[chKey] = d;
  }
  const newlyUnlocked = [];
  let toast = null;
  // 解锁链路完全由 data/difficulty.json 的 unlock 描述：requires + chapter
  for (const id of DIFF_ORDER) {
    const def = DIFFICULTIES[id];
    const rule = def && def.unlock;
    if (!rule || !rule.requires) continue;
    if (patch.unlockedDifficulties.includes(id)) continue;
    if (normalizeDifficulty(rule.requires) !== d) continue;
    if (rule.chapter != null && chapter !== rule.chapter) continue;
    patch.unlockedDifficulties.push(id);
    newlyUnlocked.push(id);
    toast = rule.toast || `解锁 ${def.name || id}`;
  }
  return { profilePatch: patch, newlyUnlocked, toast };
}

export function highestClearLabel(profile, chapter) {
  const { highestClear } = ensureProfileDiff(profile);
  const id = highestClear[String(chapter)] || highestClear[chapter];
  if (!id) return null;
  return DIFFICULTIES[normalizeDifficulty(id)] || null;
}

/** 对单个敌人套用难度乘区（幂等：打 _diffScaled 标记） */
export function scaleEnemyStats(enemy, difficulty, chapter) {
  if (!enemy || enemy._diffScaled) return enemy;
  const d = normalizeDifficulty(difficulty);
  if (d === 'normal') {
    enemy._diffScaled = 'normal';
    enemy.monsterLevel = monsterLevel(d, chapter, {
      elite: !!enemy.campAffix || (enemy.tier | 0) >= 3,
      boss: !!enemy.boss,
    });
    return enemy;
  }
  const sc = scalingOf(d);
  const elite = !!enemy.campAffix || (enemy.tier | 0) >= 3;
  const ml = monsterLevel(d, chapter, { elite, boss: !!enemy.boss });
  enemy.maxHp = Math.max(1, Math.round((enemy.maxHp || enemy.hp || 1) * sc.hp));
  enemy.hp = enemy.maxHp;
  enemy.atk = Math.max(1, Math.round((enemy.atk || 1) * sc.atk));
  enemy.xp = Math.max(1, Math.round((enemy.xp || 1) * sc.xp));
  enemy.gold = Math.max(0, Math.round((enemy.gold || 0) * sc.gold));
  enemy.monsterLevel = ml;
  enemy._diffScaled = d;
  return enemy;
}

export function scaleEnemyList(enemies, difficulty, chapter) {
  for (const e of enemies || []) scaleEnemyStats(e, difficulty, chapter);
}

export function lootIlvl(difficulty, chapter, { boss = false, elite = false } = {}) {
  const sc = scalingOf(difficulty);
  const al = areaLevel(difficulty, chapter);
  return al + (boss ? 6 : elite ? 3 : 0) + sc.tcBonus * 4;
}

/** 词条稀有度幸运偏置（0~1 额外推向更高稀有） */
export function mfBias(difficulty) {
  return scalingOf(difficulty).mf || 0;
}

export function campCooldownMul(difficulty) {
  return scalingOf(difficulty).campCdMul || 1;
}

export function fatigueStacks(difficulty) {
  return scalingOf(difficulty).fatigueStacks | 0;
}
