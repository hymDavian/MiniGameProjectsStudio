# 指定子游戏的开发规则

根目录是小游戏总集，不是一款游戏。一次只开发用户点名的那一个子目录。

## 先确定是哪一款

按这个顺序，停在第一个有值的地方：

1. 用户这条消息里写出的子游戏 id，例如 `anheihuixiang`、`huijinwangzuo`
2. `pipeline.json` 的 `activeGame`
3. 两处都没有：先问用户是哪一款，不要自己挑一个开工

选定之后，业务改动只发生在 `minigames/<id>/`。另一款子游戏、总策划文档、公共库里与这次无关的文件都不许顺手改。

## 三层各自干什么

| 层 | 路径 | 子游戏怎么用 |
|---|---|---|
| 业务 | `minigames/<id>/` 里除软链接以外的代码 | 只写玩法、关卡、数值、界面流程 |
| 平台 | `shared/platform/`，软链接进子游戏 | 广告、本地存档、云存档、排行、成就、埋点、内购只走这里 |
| 美术 | `shared/art/` | 要用的资源复制进子游戏；可复用的新资源再送回公共库 |

平台能力以 `shared/platform/contract.json` 为准。TapTap Maker 没有内购。接口返回 `capability_unavailable` 时，业务隐藏对应按钮，不要另写一套支付或分享。

激励视频只有 `ok` / `success` 为 true 才发奖。冷却和并发由公共接口拒绝，业务不要再包一层广告 SDK。

## 软链接和复制

公共平台是同一份代码，用目录联接（junction，Windows 上的目录软链接）挂进子游戏：

- H5：`minigames/<id>/vendor/platform` → `shared/platform/h5`
- Maker：`minigames/<id>/scripts/vendor` → `shared/platform/maker`

```text
node tools/pipeline.mjs link --game <id>
```

H5 业务这样接：

```js
import { createPlatform } from '../vendor/platform/index.js';
import { host } from './platformHost.js';
const platform = createPlatform({ host });
const result = await platform.ads.showRewarded({ placement: 'revive' });
if (result.ok) grantReward();
```

Maker 业务这样接：

```lua
local Platform = require("vendor.Platform")
Platform.ShowRewarded(function(result)
    if result.ok then grantReward() end
end)
```

`platformHost.js` 留在子游戏里，只负责把该项目已经安装的 233 SDK 函数交出去。公共目录里不放 SDK 哈希、不放授权文件。

美术不软链接进包体。从公共库复制到该子游戏的 `art/`：

```text
node tools/pipeline.mjs copy-art --game <id> --asset <资源id>
```

《噬渊回廊》可复用素材已入库 `shared/art/`（见 `shared/art/README.md`）；源游戏更新后执行 `node tools/import-shiyuanhuilang-art.mjs` 同步。

新做出、并且别的游戏也能用的资源，先放在该子游戏 `art/incoming/`，再入库：

```text
node tools/pipeline.mjs promote-art --game <id> --file art/incoming/<文件> --id ui.button.primary --kind ui --title 主按钮
```

只服务这一款游戏的立绘、关卡和剧情图留在子游戏内，不要入库。已有资源 id 禁止覆盖。

## 平台工具装在哪

233 乐园只在这一款 H5 子游戏的目录里安装，禁止在总集根目录运行：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File "$HOME\.233-agent\233.ps1" install-project
```

装完读该目录的 `.233-agent/233-skill.md`，再做上传、更新或广告接入。

TapTap Maker 的编辑器工具是这一条（装到 Cursor / Codex / Claude，不是装进某一个游戏目录）：

```text
npx -y @taptap/maker install --ide codex,cursor,claude
```

预览、构建、提交必须带这一款的目录，例如 `target_dir` 指向 `minigames/<id>`。不要对总集根目录构建，也不要用普通 git push 代替 Maker 的提交。

## 已有两款不要推倒重接

`anheihuixiang` 的 `src/services/`、`huijinwangzuo` 的 `scripts/Game/App/Ads.lua` 是已经在跑的接入。没有碰到它们的任务不要迁移。正在改广告、存档或排行的调用点时，新调用改走上面的公共接口，不要再增加第三套封装。

## 新开一款

```text
node tools/pipeline.mjs new --game <id> --engine h5 --title 名称 --platform 233
node tools/pipeline.mjs new --game <id> --engine maker --title 名称 --platform taptap
```

`new` 只建目录、登记和软链接。233 或 Maker 的项目绑定仍按上一节，在新目录里单独做。

## 多平台分发（233 / TapTap H5 / 虎扑）

玩法只在 `minigames/<id>/` 维护一份。额外渠道用隔离工作区 + Junction，逻辑见 `shared/distribution/README.md`。

```text
node tools/distribution.mjs init --game <id> --channel all
node tools/distribution.mjs link --game <id> --channel taptap,hupu
node tools/distribution.mjs status --game <id>
```

- **233**：子游戏根目录 `.233-agent`、`publish.json`、`npm run pack:233`（或 `scripts/pack-h5.ps1`）。
- **TapTap H5**：`channels/taptap/`，`npm run build && npm run pack` → `dist-zip/<id>-taptap-h5.zip`（根目录 `game/` 单层）。
- **虎扑**：运营文件在 `channels/hupu/`（凭证勿提交）；构建在 `channels/hupu/game/`，优先 `build:compact` 满足 500 文件上限。

H5 子游戏若沿用 `__PM_SDK_REQUIRE__` 广告/内购桥，渠道模板的 `adapter/runtime-keys.js` 会在 init 时自动对齐；业务侧无此约定则改 adapter 或改走 `vendor/platform` 公共接口。

公共 Vite 能力（内联配置、dist 裁剪、`contentBundle` 生成）在 `shared/distribution/build/` 与 `shared/distribution/scripts/`；子游戏通过 `build/vite-channel.mjs` 挂载。

Maker 子游戏（`huijinwangzuo`）仍只用 TapTap Maker 提交流程，不走 H5 渠道目录。

## 软件著作权登记（通用工具包）

办软著的材料脚本和手写签章素材在 `shared/copyright/`，见该目录 `README.md`。任何子游戏都能用：

```text
python shared/copyright/scripts/gen-copyright-pdfs.py   --project minigames/<id>   源程序 60 页 + 用户手册
python shared/copyright/scripts/merge-submission-pdf.py --project minigames/<id>   申请表 + 身份证 → 一个 5 页 PDF
```

约定：输出写进 `<项目>/copyright/`；换流水号时用 `resign-form.py` 把旧笔迹层贴到新申请表，不必重新打印手写。
平台「上传签章页」只收**一个** PDF，申请表 4 页和身份证复印件必须合并，分开传会被打回。
