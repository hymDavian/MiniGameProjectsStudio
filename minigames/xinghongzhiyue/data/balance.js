/**
 * 数值规则 —— 数据在 data/balance.json（物编「数值」页签），函数规则留在这里。
 * 普通难度 = 1.0；Diff.* 的乘区叠在上面。
 */
import { balance as BALANCE_DATA } from './gameData.js';

export const BALANCE = BALANCE_DATA;

export function xpToNextLevel(level) {
  return Math.max(1, (level | 0) * (BALANCE.xp.perLevel | 0));
}

export function mainlineKillXp(tier, boss = false) {
  if (boss) return 60;
  const { base, perTier } = BALANCE.xp.mainline;
  return base + (tier | 0) * perTier;
}

export function campKillXp(tier, elite = false) {
  const { normal, elite: eliteBase, perTier } = BALANCE.xp.camp;
  return (elite ? eliteBase : normal) + (tier | 0) * perTier;
}