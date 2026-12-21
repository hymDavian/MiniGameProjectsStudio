/**
 * 宝箱开启演出的纯函数状态机（不改规则、不碰存档、不依赖 DOM / 随机数全局状态）。
 * 时间由控制器用真实毫秒喂进 elapsedMs，渲染器与 UI 读同一份状态，暂停时一起冻结。
 * 所有坐标都是 1920×1080 的世界坐标，严格落在 ROOM_ARENA 中央舞台内。
 */
import { ROOM_ARENA } from './roomArena.js';

export const CHEST_FX_MS = 2600;
export const CHEST_SHAKE_MS = 900;
export const CHEST_BURST_MS = 1700;
export const CHEST_ASSET_IDS = Object.freeze([
  'node_chest', 'mat_metal', 'mat_wood', 'mat_herb', 'mat_crystal',
  'item_blueprint', 'item_hero_shard', 'ui_icon_ring'
]);

/** 宝箱静置在舞台中央偏下，箱底贴地；材料撒在它脚下的地面。 */
export const CHEST_STAGE = Object.freeze({
  x: ROOM_ARENA.x + ROOM_ARENA.w * .5,
  y: ROOM_ARENA.y + ROOM_ARENA.h * .62,
  width: 240
});

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const num = (n, fallback = 0) => Number.isFinite(n) ? n : fallback;
const smooth = t => { const p = clamp(t, 0, 1); return p * p * (3 - 2 * p); };

/** FNV-1a，和规则层同款：同一 id 永远得到同一场演出。 */
export function hashSeed(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** 关键帧确定性「随机」：只依赖 seed、粒子序号与盐，不消耗外部随机游标。 */
function keyedRandom(seed, index, salt) {
  let h = seed ^ Math.imul(index + 1, 0x9e3779b9) ^ Math.imul(salt + 1, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * 掉落计划：前几颗是本次真实收益的高亮图标，其余是装饰性「箱底散料」，
 * 没有数量标注，不暗示额外收益。落点散布在箱前地面并钳进舞台。
 * @param {any} fx @returns {any[]}
 */
export function chestDropPlan(fx = {}) {
  const seed = Number.isFinite(fx.seed) ? (fx.seed >>> 0) : hashSeed(String(fx.id ?? 'chest'));
  const loot = Array.isArray(fx.loot)
    ? fx.loot.filter(item => item && typeof item.icon === 'string').slice(0, 8) : [];
  const count = clamp(12 + loot.length * 2, 12, 18);
  const debris = ['mat_metal', 'mat_wood', 'mat_herb', 'mat_crystal'];
  const drops = [];
  for (let i = 0; i < count; i++) {
    const r = salt => keyedRandom(seed, i, salt);
    const special = i < loot.length;
    const item = special ? loot[i] : null;
    drops.push(Object.freeze({
      icon: special ? item.icon : debris[Math.floor(r(0) * debris.length)],
      label: special ? String(item.label || '') : '',
      special,
      startX: CHEST_STAGE.x + (r(1) - .5) * 70,
      startY: CHEST_STAGE.y - 96,
      landX: clamp(CHEST_STAGE.x + (r(2) - .5) * 700, ROOM_ARENA.x + 36, ROOM_ARENA.x + ROOM_ARENA.w - 36),
      landY: clamp(CHEST_STAGE.y + 14 + r(3) * 116, ROOM_ARENA.y + 60, ROOM_ARENA.y + ROOM_ARENA.h - 30),
      delay: Math.floor((i * 47 + r(4) * 140) % 460),
      flight: 480 + r(5) * 260,
      // 抛物线上扬不超过舞台顶边，避免材料飞出可见区域被裁掉。
      rise: 80 + r(6) * 80,
      size: special ? 70 : 44,
      spin: (r(7) - .5) * 1.6
    }));
  }
  return drops;
}

/**
 * 演出关键帧：晃动 → 开盖抛料 → 散落静置，末尾整体淡出。
 * @param {any} fx @returns {any}
 */
export function chestPerformance(fx = {}) {
  const duration = clamp(num(fx.durationMs, CHEST_FX_MS), 1, 60000);
  const elapsed = clamp(num(fx.elapsedMs), 0, duration);
  const phase = elapsed < CHEST_SHAKE_MS ? 'shake'
    : elapsed < CHEST_BURST_MS ? 'burst' : 'settle';
  const shakeT = clamp(elapsed / CHEST_SHAKE_MS, 0, 1);
  const shaking = phase === 'shake';
  const amp = shaking ? 2 + 14 * shakeT : 0;
  const lidT = (elapsed - CHEST_SHAKE_MS) / (CHEST_BURST_MS - CHEST_SHAKE_MS);
  const glow = phase === 'shake' ? .25 + .25 * shakeT
    : phase === 'burst' ? 1 - .55 * clamp(lidT, 0, 1) : .35;
  const fade = elapsed > duration - 260 ? clamp((duration - elapsed) / 260, 0, 1) : 1;
  const drops = chestDropPlan(fx).map(drop => {
    const t = (elapsed - CHEST_SHAKE_MS - drop.delay) / drop.flight;
    if (t <= 0) return null; // 还没飞出箱口
    const p = Math.min(1, t);
    const x = drop.startX + (drop.landX - drop.startX) * p;
    const arc = Math.sin(Math.PI * p) * drop.rise;
    const after = (t - 1) * drop.flight;
    const bounce = p < 1 ? 0 : Math.max(0, 1 - after / 180) * Math.sin(after / 38) * 7;
    const y = drop.startY + (drop.landY - drop.startY) * p - arc - bounce;
    return { ...drop, x, y, p, alpha: fade, rot: drop.spin * p, landed: p >= 1 };
  }).filter(Boolean);
  return {
    phase, progress: elapsed / duration, elapsed, duration,
    shakeX: shaking ? Math.sin(elapsed / 32) * amp : 0,
    shakeRot: shaking ? Math.sin(elapsed / 28) * .012 * amp : 0,
    lid: phase === 'shake' ? 0 : smooth((elapsed - CHEST_SHAKE_MS) / 520),
    glow, fade, drops
  };
}

const LOOT_LABELS = Object.freeze({ metal: '金属', wood: '木材', herb: '草药', crystal: '魔晶' });

/** 从真实收益派生高亮掉落物；不标注数量，装饰碎料由 chestDropPlan 补齐。 */
export function chestLoot(reward = {}) {
  const loot = [];
  const materials = reward && typeof reward.materials === 'object' && reward.materials ? reward.materials : {};
  for (const id of Object.keys(materials).sort()) {
    if (num(materials[id], 0) > 0) loot.push({ icon: 'mat_' + id, label: LOOT_LABELS[id] || id });
  }
  for (const item of Array.isArray(reward?.treasures) ? reward.treasures : []) {
    const icon = typeof item === 'string' ? item : item && (item.kind || item.id);
    if (icon) loot.push({ icon, label: '宝物' });
  }
  if (Array.isArray(reward?.blueprints) && reward.blueprints.length) loot.push({ icon: 'item_blueprint', label: '图纸' });
  if (num(reward?.shards, 0) > 0) loot.push({ icon: 'item_hero_shard', label: '英雄碎片' });
  return loot;
}

/** 演出面板的旁白，和画布阶段同源。 */
export function chestCaption(fx = {}) {
  const phase = chestPerformance(fx).phase;
  return phase === 'shake' ? '箱盖松动，锁扣咯咯作响……'
    : phase === 'burst' ? '宝箱开启，材料洒了一地！'
      : '散落的收益已暂存，待守波成功后带回。';
}
