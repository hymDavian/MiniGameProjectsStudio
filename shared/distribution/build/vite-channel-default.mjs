import { inlineConfigsPlugin } from './inline-configs.js';
import { trimRuntimeAssetsPlugin } from './trim-runtime-assets.js';
import { loadPublishTrimDirs } from './load-publish-trim-dirs.mjs';

/**
 * @param {{ gameRoot: string, channelRoot: string, inline?: object, trim?: object }} ctx
 */
export function defaultChannelPlugins(ctx) {
  const plugins = [
    inlineConfigsPlugin({ root: ctx.gameRoot, ...(ctx.inline || {}) }),
  ];
  const trimDirs = loadPublishTrimDirs(ctx.gameRoot);
  if (trimDirs.length > 0) {
    plugins.push(trimRuntimeAssetsPlugin({ trimDirs, ...(ctx.trim || {}) }));
  }
  return plugins;
}

/** @param {{ gameRoot: string, channelRoot: string }} ctx */
export function taptapPlugins(ctx) {
  return defaultChannelPlugins(ctx);
}

/** @param {{ gameRoot: string, channelRoot: string }} ctx */
export function hupuPlugins(ctx) {
  return defaultChannelPlugins(ctx);
}