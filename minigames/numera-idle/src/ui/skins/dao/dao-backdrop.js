/**
 * 丹道工坊叙事背景层：随阶段扩建——
 * 初识丹火 → 药圃初成 → 灵丹成炉 → 丹道通玄。
 * 纯背景装饰，不挂交互；节点带 scene-deco 以便场景重建时整体清理。
 * 独立成模块，便于在无浏览器环境下做布景结构烟测。
 */
import { el } from "../dom.js";

/** @param {number} stage 已完成阶段数（0 = 初识丹火） */
export function buildBackdrop(stage) {
  const bg = el("div", "scene-deco dao-bg");
  // 恒有：后墙木架 + 丹火小炉（初识丹火）
  bg.append(el("div", "dao-wall"), el("div", "dao-hearth"));

  if (stage >= 1) bg.append(daoHerbs(), daoMortar());       // 药圃初成
  if (stage >= 2) bg.append(daoCauldron(), daoGarden());    // 灵丹成炉
  if (stage >= 3) bg.append(daoScrolls(), daoRing());       // 丹道通玄

  return bg;
}

function daoHerbs() {
  const g = el("div", "dao-herbs");
  g.append(el("i", "dao-herb", "🌿"), el("i", "dao-herb", "🌿"));
  return g;
}

function daoMortar() { return el("div", "dao-mortar"); }

function daoCauldron() { return el("div", "dao-cauldron"); }

function daoGarden() { return el("div", "dao-garden"); }

function daoScrolls() {
  const g = el("div", "dao-scrolls");
  g.append(el("i", "dao-scroll", "📜"), el("i", "dao-scroll", "📜"));
  return g;
}

function daoRing() { return el("div", "dao-ring"); }
