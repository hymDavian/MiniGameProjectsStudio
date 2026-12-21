/** 战斗倍速：只缩放模拟步进，不缩放真实时间、UI 刷新或存档节奏。 */
export const SPEED_STEPS = Object.freeze([1, 2, 3]);

/** 非法值一律回落到 1 倍，避免外部注入把 accumulator 拉成 NaN 或负数。 */
export function normalizeSpeed(value) {
  return SPEED_STEPS.indexOf(value) >= 0 ? value : 1;
}

/** 点击循环 1 → 2 → 3 → 1。 */
export function nextSpeed(value) {
  const index = SPEED_STEPS.indexOf(normalizeSpeed(value));
  return SPEED_STEPS[(index + 1) % SPEED_STEPS.length];
}

/**
 * 把一帧的真实间隔换算成模拟时间。
 * 先夹住极端帧（后台回前台等），再乘倍率；否则倍率会把一次卡顿放大成一大跳。
 */
export function scaledFrameMs(ms, speed) {
  const safeMs = Math.min(100, Math.max(0, Number(ms) || 0));
  return safeMs * normalizeSpeed(speed);
}

/** 每帧允许补的最大模拟步数。倍速越高给越多预算，低帧率下也不丢步。 */
export function maxStepsForSpeed(speed) {
  return 6 * normalizeSpeed(speed);
}
