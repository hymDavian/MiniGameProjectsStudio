/**
 * 场景文档（src/partymaker-scenes/*.json）只在运行时 fetch，不会被 Vite 自动打包。
 *
 * 233 宿主通常注入场景运行时；本地预览与没有宿主注入的渠道（TapTap/Hupu）需要把
 * 清单与场景 JSON 原样 emit 进 dist，供 src/local/partySceneRuntime.js 按相同相对路径读取。
 * root（`npm run build` / `npm run build:release`）与 `channels/taptap` 共用本插件，
 * 避免再次出现「构建成功但战役/演练地图加载失败」。
 */
import fs from 'node:fs';
import path from 'node:path';

/**
 * 把 `src/partymaker-scenes/*.json` 原样 emit 到产物的同名路径。
 * @param {{ gameRoot: string }} ctx 子游戏根目录（含 `src/partymaker-scenes`）
 */
export function sceneDocumentsPlugin(ctx) {
  const gameRoot = ctx && ctx.gameRoot;
  const sceneDir = gameRoot ? path.join(gameRoot, 'src', 'partymaker-scenes') : '';
  return {
    name: 'tieguanzhixia-scene-documents',
    apply: 'build',
    generateBundle() {
      if (!sceneDir || !fs.existsSync(sceneDir)) return;
      for (const name of fs.readdirSync(sceneDir)) {
        if (!name.endsWith('.json')) continue;
        this.emitFile({
          type: 'asset',
          fileName: `src/partymaker-scenes/${name}`,
          source: fs.readFileSync(path.join(sceneDir, name)),
        });
      }
    },
  };
}
