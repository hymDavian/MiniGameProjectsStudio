/**
 * 面包房叙事背景层：随阶段推进扩建——
 * 面团小摊 → 小镇店铺 → 港口船队 → 王国供应 → 群岛传奇。
 * 纯背景装饰，不挂交互；节点带 scene-deco 以便场景重建时整体清理。
 * 独立成模块，便于在无浏览器环境下做布景结构烟测。
 */
import { el } from "../dom.js";

/** @param {number} stage 已完成阶段数（0 = 新手订单） */
export function buildBackdrop(stage) {
  const bg = el("div", "scene-deco wk-bg");
  // 恒有：后墙 + 暖光小窗（新手订单）
  bg.append(el("div", "wk-wall"), el("div", "wk-window"));

  if (stage >= 1) bg.append(bgShelves(), bgSign());       // 小镇扩建
  if (stage >= 2) bg.append(bgCrates(), bgRail());        // 港口船队
  if (stage >= 3) bg.append(bgAwning(), bgBanners());    // 王国供应
  if (stage >= 4) bg.append(bgTrophy(), bgLegendGlow()); // 群岛传奇

  return bg;
}

function bgShelves() {
  const g = el("div", "wk-shelves");
  for (const jar of ["🫙", "🍪", "🥨", "🧁"]) g.append(el("i", "wk-jar", jar));
  return g;
}

function bgSign() { return el("div", "wk-sign", "🍪"); }

function bgCrates() {
  const g = el("div", "wk-crates");
  g.append(el("i", "wk-crate", "📦"), el("i", "wk-crate", "🧺"));
  return g;
}

function bgRail() { return el("div", "wk-rail"); }

function bgAwning() { return el("div", "wk-awning"); }

function bgBanners() {
  const g = el("div", "wk-banners");
  g.append(el("i", "wk-banner", "🚩"), el("i", "wk-banner", "🚩"));
  return g;
}

function bgTrophy() { return el("div", "wk-trophy", "🏆"); }

function bgLegendGlow() { return el("div", "wk-legend-glow"); }
