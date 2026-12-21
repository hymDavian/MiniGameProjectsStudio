# MiniGameProjectsStudio · 小游戏总集

多个 H5 / Maker 小游戏的统一工作区：玩法代码按子游戏隔离，平台能力、可复用美术与多渠道分发脚本收口在 `shared/`。

## 仓库结构

```text
.
├── AGENTS.md                 # 开发规则（先读：选游戏、三层分工、接入约定）
├── pipeline.json             # 已登记子游戏与平台联接配置
├── 启动测试台.bat             # 一键打开本地可视化测试台
├── minigames/                # 各子游戏业务代码
│   ├── anheihuixiang/        # 暗黑回响（H5）
│   ├── chengbaozhengfeng/    # 城堡争锋（H5）
│   ├── fuwenzhan/            # 符文栈：法术编译所（H5）
│   ├── huijinwangzuo/        # 灰烬王座（TapTap Maker / Lua）
│   ├── mofayujin/            # 末法余烬（H5 · 塔防 Roguelike）
│   ├── numera-idle/          # 万象数核（放置增量 H5）
│   └── xinghongzhiyue/       # 猩红之约（浏览器 RTS-RPG）
├── shared/
│   ├── platform/             # 平台桥接：广告 / 存档 / 云存档 / 排行 / 成就 / 内购 / 埋点
│   ├── art/                  # 可复用美术素材（图标 / 音频 / 地形 / 角色 / 宣传图）
│   ├── distribution/         # 多渠道适配、构建裁剪与打包脚本
│   └── copyright/            # 软著材料生成脚本（隐私签章素材不入库）
├── tools/
│   ├── pipeline.mjs          # 游戏登记、平台联接、美术入库/复制
│   ├── distribution.mjs       # 渠道隔离工作区初始化与联接
│   ├── launcher/             # 本地可视化测试台（端口 4399）
│   └── import-shiyuanhuilang-art.mjs
└── 游戏策划总规划/            # 总策划方案文档
```

### 三层分工

| 层 | 路径 | 职责 |
|---|---|---|
| 业务 | `minigames/<id>/` | 玩法、关卡、数值、界面流程 |
| 平台 | `shared/platform/` | 广告、存档、云存档、排行、成就、内购、埋点，经目录联接挂进子游戏 |
| 美术 | `shared/art/` | 可复用素材；需要时复制进子游戏，新素材再回收入库 |

## 子游戏一览

| ID | 名称 | 引擎 / 形态 | 渠道 | 本地命令 |
|---|---|---|---|---|
| `anheihuixiang` | 暗黑回响 | H5 · Vite | 233 / TapTap H5 / 虎扑 | `pnpm dev` |
| `chengbaozhengfeng` | 城堡争锋 | H5 · Vite | 233 / TapTap H5 / 虎扑 | `pnpm dev` |
| `fuwenzhan` | 符文栈：法术编译所 | H5 · Vite | 233 | `pnpm dev` |
| `huijinwangzuo` | 灰烬王座 | TapTap Maker · Lua | TapTap | 用 Maker 编辑器打开目录 |
| `mofayujin` | 末法余烬 | H5 · Vite · 塔防 Roguelike | 233 | `pnpm dev` |
| `numera-idle` | 万象数核 | H5 · 放置增量 · Vite | — | `npm run dev` |
| `xinghongzhiyue` | 猩红之约 | 浏览器 RTS-RPG | — | `npm run editor` |

## 环境要求

- Node.js 22.x
- H5 子游戏依赖 pnpm 9.15.4（`corepack enable` 后自动启用）；`numera-idle` 使用 npm
- Git LFS（素材由 LFS 管理，见下节）

## 克隆与素材下载

本仓库的图片、3D 模型、音频、视频、PDF 由 **Git LFS** 跟踪。克隆时务必拉取 LFS 对象：

```bash
# 方式一：克隆时直接拉取 LFS
git lfs clone https://github.com/hymDavian/MiniGameProjectsStudio.git

# 方式二：普通克隆后补拉 LFS
git clone https://github.com/hymDavian/MiniGameProjectsStudio.git
cd MiniGameProjectsStudio
git lfs pull
```

未执行 `git lfs pull` 时，素材文件只会显示为 LFS 指针，游戏无法正常加载图片 / 模型 / 音频。

## 本地运行

### 可视化测试台（推荐）

双击根目录 `启动测试台.bat`，或命令行：

```bash
node tools/launcher/server.mjs
```

测试台默认端口 `4399`（被占用时自动顺延），在页面上选择子游戏一键启动 / 停止 / 浏览器打开。

### 单个 H5 子游戏

```bash
cd minigames/<id>
pnpm install        # 首次安装依赖（numera-idle 用 npm install）
pnpm dev            # 本地开发（numera-idle：npm run dev）
pnpm build          # 生产构建
pnpm preview        # 预览构建产物
```

### 流水线命令

```bash
# 平台联接重建（vendor/platform、scripts/vendor 指向 shared/platform）
node tools/pipeline.mjs link --game <id>

# 从公共美术库复制素材进子游戏
node tools/pipeline.mjs copy-art --game <id> --asset <资源id>

# 子游戏新素材回收入公共库
node tools/pipeline.mjs promote-art --game <id> --file art/incoming/<文件> --id <资源id> --kind ui --title <标题>

# 新建子游戏
node tools/pipeline.mjs new --game <id> --engine h5 --title 名称 --platform 233
node tools/pipeline.mjs new --game <id> --engine maker --title 名称 --platform taptap

# 多渠道工作区
node tools/distribution.mjs init --game <id> --channel all
node tools/distribution.mjs link --game <id> --channel taptap,hupu
node tools/distribution.mjs status --game <id>
```

## 开发约定

- 一次只开发用户点名的那一款子游戏，业务改动限定在 `minigames/<id>/`，不要顺手改其他子游戏或公共库的无关部分。
- 平台能力只走 `shared/platform/` 的公共接口，不新增第三套封装；激励视频仅在 `ok / success` 为 true 时发奖。
- 详细规则、接入示例与渠道流程见 [AGENTS.md](AGENTS.md)。

## 版本库说明

- **依赖与构建产物不入库**：`node_modules/`、`dist/`、`build/`、`exports/`、`h5/`、`dist-zip/`、编辑器缓存、日志与临时态均已在 `.gitignore` 忽略。
- **凭证与隐私材料不入库**：渠道 `credentials.json` / `activity.json`、`.env`、token 仅本地留存；身份证、签名、手抄承诺、申请表签章页等软著隐私件不入库，保留 `*.example` 模板。
- **素材走 LFS**：模型 / 图片 / 音频 / 视频 / PDF 由 LFS 跟踪，代码与文本走普通 Git，跟踪清单见 [.gitattributes](.gitattributes)。
- 模型导入中间素材（`huijinwangzuo/assets/import/`）为本地源件，不纳入版本库。
