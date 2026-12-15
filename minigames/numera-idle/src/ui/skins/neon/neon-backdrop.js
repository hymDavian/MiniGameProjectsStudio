/**
 * 星海叙事背景层：随阶段推进扩建——
 * 近港巡航 → 星轨组网 → 深空信标。
 * 纯背景装饰，不挂交互；节点带 scene-deco 以便场景重建时整体清理。
 * 独立成模块，便于在无浏览器环境下做布景结构烟测。
 */
import { el } from "../dom.js";

/** @param {number} stage 已完成阶段数（0 = 近港巡航） */
export function buildBackdrop(stage) {
  const bg = el("div", "scene-deco nh-bg");
  // 恒有：岸线 + 港湾水面（近港巡航）
  bg.append(el("div", "nh-shore"), el("div", "nh-water"));

  if (stage >= 1) bg.append(nhCranes(), nhPylons());  // 星轨组网
  if (stage >= 2) bg.append(nhBeacon(), nhBuoys());  // 深空信标

  return bg;
}

function nhCranes() {
  const g = el("div", "nh-cranes");
  g.append(el("i", "nh-crane", "📡"), el("i", "nh-crane", "🛰️"));
  return g;
}

function nhPylons() {
  const g = el("div", "nh-pylons");
  g.append(el("i", "nh-pylon"), el("i", "nh-pylon"), el("i", "nh-pylon"));
  return g;
}

function nhBeacon() { return el("div", "nh-beacon", "🗼"); }

function nhBuoys() {
  const g = el("div", "nh-buoys");
  g.append(el("i", "nh-buoy", "🔵"), el("i", "nh-buoy", "🔵"));
  return g;
}
