/**
 * 子游戏 build/vite-channel.mjs 默认实现。
 * init 时复制到 minigames/<id>/；可按游戏追加插件或改内联配置列表。
 */
import { inlineConfigsPlugin } from '../../../shared/distribution/build/inline-configs.js';
import { trimRuntimeAssetsPlugin } from '../../../shared/distribution/build/trim-runtime-assets.js';
import { loadPublishTrimDirs } from '../../../shared/distribution/build/load-publish-trim-dirs.mjs';
import { sceneDocumentsPlugin } from './scene-documents.mjs';

/**
 * 233 的 iap.appKey/cpId 只属于 233 入口；TapTap/虎扑包不消费这两个值，也不应携带。
 * 同时处理 index 内联的 window.__PM_PROJECT_CONFIGS__ 与 boot 后续 fetch 的 game-*.json 资产。
 */
function stripLeyuanCredentialsPlugin() {
  return {
    name: 'tieguanzhixia-strip-leyuan-credentials',
    enforce: 'post',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        return html.replace(/window\.__PM_PROJECT_CONFIGS__=(\{[\s\S]*?\});<\/script>/, (match, json) => {
          try {
            const payload = JSON.parse(json);
            const game = payload && payload['src/config/game.json'];
            if (!game || !game.iap) return match;
            delete game.iap;
            return 'window.__PM_PROJECT_CONFIGS__=' + JSON.stringify(payload).replace(/</g, '\\u003c') + ';</script>';
          } catch (_) {
            return match;
          }
        });
      },
    },
    generateBundle(_options, bundle) {
      for (const item of Object.values(bundle)) {
        if (!item || item.type !== 'asset' || !/\.json$/.test(item.fileName)) continue;
        const text = typeof item.source === 'string' ? item.source : Buffer.from(item.source).toString('utf8');
        if (!/"appKey"\s*:/.test(text)) continue;
        try {
          const data = JSON.parse(text);
          if (!data || !data.iap) continue;
          delete data.iap;
          item.source = JSON.stringify(data);
        } catch (_) {
          // 不是目标 JSON 时原样保留。
        }
      }
    },
  };
}

/**
 * 渠道公共插件：内联配置 + 按 publish-trim-dirs.json 裁掉 233 专属素材 + 场景 JSON emit
 * + 去掉不属于渠道包的 233 iap 凭据。
 * 保留 bgm wav（dropWavInBgm:false）：BGM 文件缺失时业务才退回程序合成旋律。
 * sceneDocumentsPlugin 与 root/release 共用（build/scene-documents.mjs）。
 */
function channelPlugins(ctx) {
  const trimDirs = loadPublishTrimDirs(ctx.gameRoot);
  const plugins = [inlineConfigsPlugin({ root: ctx.gameRoot })];
  if (trimDirs.length > 0) {
    plugins.push(trimRuntimeAssetsPlugin({ trimDirs, dropWavInBgm: false }));
  }
  plugins.push(sceneDocumentsPlugin(ctx));
  plugins.push(stripLeyuanCredentialsPlugin());
  return plugins;
}

/** @param {{ gameRoot: string, channelRoot: string }} ctx */
export function taptapPlugins(ctx) {
  return channelPlugins(ctx);
}

/** @param {{ gameRoot: string, channelRoot: string }} ctx */
export function hupuPlugins(ctx) {
  return channelPlugins(ctx);
}

export function taptapAliases() {
  return [];
}

export function hupuAliases() {
  return [];
}
