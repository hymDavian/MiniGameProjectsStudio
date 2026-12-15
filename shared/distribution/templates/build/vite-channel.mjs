/**
 * 子游戏 build/vite-channel.mjs 默认实现。
 * init 时复制到 minigames/<id>/build/；可按游戏追加插件或改内联配置列表。
 */
import { taptapPlugins as defaultTap, hupuPlugins as defaultHupu } from '../../../shared/distribution/build/vite-channel-default.mjs';

/** @param {{ gameRoot: string, channelRoot: string }} ctx */
export function taptapPlugins(ctx) {
  return defaultTap(ctx);
}

/** @param {{ gameRoot: string, channelRoot: string }} ctx */
export function hupuPlugins(ctx) {
  return defaultHupu(ctx);
}

export function taptapAliases() {
  return [];
}

export function hupuAliases() {
  return [];
}