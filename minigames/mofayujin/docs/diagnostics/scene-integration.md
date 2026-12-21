# 场景与世界资源接线

本模块只负责稳定世界数据、资源准备和 Canvas 消费；不修改 boot、main、index、APM 或普通 UI。构建、Scene Contract 和真实入口自测由主代理统一执行，本轮没有运行。

## 文件真源

- `src/partymaker-scenes/manifest.json`：`startupMode=scene`，入口 `scene-entry`，横屏 1920×1080，稳定预览策略已启用。
- `entry.scene.json`：封面、唯一开始 portal、标签。
- `ruins/forest/library/rift.scene.json`：分别为晶矿废墟、腐化森林、古代书库、裂隙。正式图片、位置、尺寸、层级、锚点、初始外观均在节点内，不得另写固定布局。
- 四点位分别有 8/9/9/10 个候选塔位；`default-slot` 标出 6/7/7/8 个合法默认塔位。代码随机关闭/替换 1–2 个默认位置，最终可用数量仍精确为 6/7/7/8。
- 世界背景节点 `editorPreview.params` 承载 `pointId / slotCount / coverageRadius / maxAttempts / randomCloseMax`。默认覆盖保障半径 360 世界单位，已与领域代理约定实际塔射程不低于此值；不是炮弹溅射半径。
- `public/data/asset_manifest.json` 是稳定图片 ID 真源，所有 `slots[].id` 原样保留；Scene `resource.assetId` 按平台契约使用精确资源路径，而不是 slot ID。

## 资源 API

```js
import { loadWorldAssets, getBattleLayout, waitForSceneRuntime } from './adapters/worldAssets.js';
const assets = await loadWorldAssets();
```

`assets` 提供：

- `manifest`：原图片清单；`byId[id]`：完整原 slot，保留 `assembly`、尺寸、优先级和备注。
- `images: Map<id, Image>`、同步 `image(id): Image|undefined`、同步 `url(id): string`、`idForPath(path): id`。
- `load(id)`、`preload(ids)`、`retry(ids?)`：显式 Promise；失败为中文 Error，未吞掉。`errors` 保存可重试错误。调用 `image` 不偷偷发起请求。
- `ready`：仅关键图片真正 load/decode 完成才为 true；旧 registry `assetsReady` 不用于成功判定。P0 战斗/常用操作图和当前入口图片预加载，其余按需加载。
- `sceneManifest`、`sceneData: Map<sceneId,snapshot>`、`currentScene`、战斗交接后的 `consumerScene`。
- `captureCurrentScene()`：读取实时 `getDocument/getState/resolveAsset`，核对 `sceneId/revision/nodeCount` 并保存快照。
- `preloadScene(snapshot)`：确保快照的所有图片均已解码。
- `openBattleScene(pointId)`：进入对应平台场景，保存当前文档/身份及解析后的图片地址，预加载后退出 Scene Runtime；返回快照。调用前主代理必须先隐藏其代码根，调用失败时不要显示半成品战场。
- `getBattleLayout(pointId,seed)`：实例方法与模块同名导出等价，要求先成功 `openBattleScene`。

图片 URL 一律通过原有 `publicAsset/manifestPathToUrl`；场景图片优先使用 `runtime.resolveAsset` 的结果，不对已解析 URL 再加 public 或 base 前缀。

## 入口与唯一根交接

1. 主代理在等待期间仅保留可恢复加载提示，隐藏/移除模板 placeholder 和代码入口 UI，不另建开始首页。平台按清单注入并呈现入口。
2. `waitForSceneRuntime` 会等待迟到注入及 `runtime.ready`，不会因模块加载瞬间未注入而永久放弃；失败后可重新调用并继续监听真实事件。
3. 监听 `window` 的 `partymaker:scene-enter` 获取真实入口到达。再读取 `runtime.getState/getDocument`，等待渲染帧并观察实际唯一入口/可交互状态后，才报告 app ready。资源 ready 不等于交互 ready。
4. 唯一开始节点 `id=entry-start`、`logicKey=entry.start`、`role=portal`、`portalAction=exit-game`。节点中心由实时 transform 读取；当前中心为 `(960,820)`，尺寸 `420×140`，锚点 `0.5/0.5`。
5. 仅处理 `partymaker:scene-gameplay` 中 `detail.type==='exit-game' && detail.sceneId==='scene-entry' && detail.logicKey==='entry.start'`。这是内置 portal 已退出后的通知，不能再调用 `exit()` 重复退出。此时再显示真实 menu/完整 UI 唯一根。事件没有 `action/eventType/kind` 等兼容别名。
6. 进入战斗：隐藏代码根 → `await assets.openBattleScene(pointId)` → `const layout=getBattleLayout(pointId,seed)` → 将 layout 原样交给 run → 显示代码战场唯一根。禁止 ready/open 后立即退出并启动硬编码关卡。
7. `sceneData.document` 和 `assetUrls` 是真实 runtime 的脱离副本/地址，不能将修改副本当编辑器写回。每次重新进入战斗重新读取实时文档，不从磁盘 JSON 或另一套数组兜底。

公开 Runtime API 仅使用 `ready / enter / goto / open / exit / restart / getState / getManifest / getDocument / resolveAsset / activateNode`。事件仅使用 `partymaker:scene-enter / scene-exit / scene-reset / scene-gameplay`。入口 Scene Node 是平台 Canvas 内容，公开契约没有每节点 DOM selector，不得假造 `[data-node-id]`。测试应从当前节点 transform 和实际场景画布边界映射 portal 中心，确认命中后发真实输入；不要用 `activateNode` 绕过遮挡做入口验收。

## 战斗布局与 Canvas

`getBattleLayout` 返回：

```js
{
  slots: [{ id, x, y, assetId, imageId, node }],
  collectors: [{ id, x, y, kind, assetId, imageId, node }],
  core: { id, x, y, assetId, imageId, node },
  background: { id, x, y, assetId, imageId, node },
  sceneId, sceneRevision, nodeCount, sceneData,
  coverageRadius, coveringPair, attempts, fallback, closedSlotIds
}
```

原样保留 `node/sceneData/background`，renderer 读取节点尺寸、锚点、外观和资源。`kind` 为 `crystal/wood/herb`；无独立采集档位图片，档位变化属于代码状态。动态敌人路线可从当前采集器、法核及文档画布左缘派生，不再维护固定路径几何。

每次随机枚举两塔覆盖三采集器的合法组合，最多 20 次；失败回当前文档的 `default-slot` 骨架。若编辑后的默认骨架本身不合法则明确报错，绝不使用另一套固定坐标假装成功。

Canvas-only 辅助绘制，在 renderer 的世界矩阵中调用：

```js
assets.drawScene(ctx, { width: 1920, height: 1080 }, run.sceneData, {
  roles: ['background', 'slot'],
  slotIds: run.slots.map(slot => slot.id)
});
```

`roles` 为 `background/slot/collector/core/decoration`，另支持 `excludeRoles`。不传过滤时会绘制文档中全部可见候选，故战斗应传入可用 `slotIds`。核心和采集器若由 renderer 按动态状态绘制，不要在上述 roles 中重复包含它们。helper 不创建 DOM、不接输入、不改玩法。背景应在完整视口 full bleed 绘制（必要时 cover 裁切）；前景统一中央世界矩阵，不能将背景包进 HUD safe-area 的内缩容器。

## 主代理验收交接

统一 ProjectCheck 必须检查场景契约与真实资源引用；之后真实输入分别观察入口和接管战斗两态。`scene.integration` 应记录 runtime `sceneId/sceneRevision/nodeCount` 与 `run.sceneData` 同名字段逐一一致；入口可见 Scene Runtime 根为 1、代码根为 0，交接后反之，总根数恒为 1。重玩/下一点位也重新走文档捕获，最终构建修订必须与实际测试修订一致。本说明不代表已经完成这些运行验收。
