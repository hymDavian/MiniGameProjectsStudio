/**
 * 实验室叙事背景层：随阶段推进扩建——
 * 数据萌芽 → 轨道成型 → 量子跃迁 → 维度震荡 → 超维边界。
 * 纯背景装饰，不挂交互；节点带 scene-deco 以便场景重建时整体清理。
 * 独立成模块，便于在无浏览器环境下做布景结构烟测。
 */
import { el } from "../dom.js";

/** @param {number} stage 已完成阶段数（0 = 数据萌芽） */
export function buildBackdrop(stage) {
  const bg = el("div", "scene-deco lab-bg");
  // 恒有：后墙板 + 监控显示器（数据萌芽）
  bg.append(el("div", "lab-wall"), el("div", "lab-monitor"));

  if (stage >= 1) bg.append(labRacks(), labConduit());       // 轨道成型
  if (stage >= 2) bg.append(labChamber(), labHolo());        // 量子跃迁
  if (stage >= 3) bg.append(labRift(), labArc());            // 维度震荡
  if (stage >= 4) bg.append(labBoundary(), labBeacon());    // 超维边界

  return bg;
}

function labRacks() {
  const g = el("div", "lab-racks");
  g.append(el("i", "lab-rack", "🖥️"), el("i", "lab-rack", "🖥️"));
  return g;
}

function labConduit() { return el("div", "lab-conduit"); }

function labChamber() { return el("div", "lab-chamber"); }

function labHolo() {
  const g = el("div", "lab-holo");
  g.append(el("i", "lab-ring"), el("i", "lab-ring"));
  return g;
}

function labRift() { return el("div", "lab-rift"); }

function labArc() { return el("div", "lab-arc"); }

function labBoundary() { return el("div", "lab-boundary"); }

function labBeacon() { return el("div", "lab-beacon", "📡"); }
