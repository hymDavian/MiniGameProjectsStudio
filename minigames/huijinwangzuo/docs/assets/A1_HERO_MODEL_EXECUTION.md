# A1 · 合规骑士主角模型接入报告

> 版本：v1 · 2026-11-27 · 主理人代理执行（工程结论待 engineering-lead 复核）
> 用户指令："先接入测试看看具体游戏内效果"（对方案 A1 的实质确认）

---

## 1. 背景：一次判断更正

此前 A2 执行时，把 `hero_knight` 模型误判为《暗黑回响》迁入存量，按 R1 红线改键为 `npc_knight` 并禁止用于主角。

本轮核查 `.maker/assets/generated-assets.json` 证实：该模型是**本项目 2026-11-26 自行生成**：
- `tool: create_3d_asset`，本项目 session，createdAt `2026-11-26T11:41:59Z`
- 输入为 `assets/image/ref/mcp_hero_knight_reference_1k.png`（灰烬骑士立绘衍生图）
- 11:33 先出 front/left/back/right 四视图，经 reviewed 审批门后才生成 → 审批已过
- 产物 `rig-1-7becc17b….mdl` + 基础 `.mdl` 均已落盘

**结论**：该模型属于"主角按本项目立绘重新生成"的合规产物，符合 R1 本意，不属于被禁用的《暗黑回响》存量。此前一刀切是误判。

---

## 2. 改动（唯一文件：`scripts/Game/Data/LegacyModels.lua`）

备份：`scripts/Game/Data/LegacyModels.lua.bak-a1`（改动前）

| 项 | 改动 |
|---|---|
| R1 定义 | 精确化为"仅《暗黑回响》迁入存量禁用于主角；本项目 `create_3d_asset` 按立绘自生成的模型合规" |
| 分表 | 新增 `LegacyModels.HeroModels`（本项目自生成主角模型），与 `LegacyModels.ById`（存量敌人/NPC）**物理隔离** |
| `HeroMap` | 恢复 `hero_knight = "hero_knight"`（指向 HeroModels），其余 3 名主角缺席 → 保持默认占位 |
| `ForHero()` | 由"恒返回 nil"改为"只查 HeroModels"，永不触碰 ById 存量表（结构上保证 R1） |
| `npc_knight` | 保留在存量表（其 FBX 确为暗黑回响资产），但主角不再走它 |

**未改动**：`CharacterView.lua` / `Player.lua`（链路本就正确：`Player.Create → CharacterView.Create({heroId}) → ForHero`）、未调任何 `create_3d_asset`、未提交 git。

---

## 3. 验证结果

| 检查 | 结果 |
|---|---|
| `python3 .tmp/parse_check.py` | **ALL 132 LUA FILES PARSE OK** |
| R1 静态守卫 | HeroMap 仅 `hero_knight`；HeroModels 独立表；ForHero 只导出 HeroModels 且不碰 ById；9 个存量敌人仍禁用 |
| 模型文件 | `rig-1-7becc17b….mdl` 存在，1,237,926 字节 |
| 链路复核 | `ForHero` 不检查全局 `enabled`（该开关只管存量敌人）；`CharacterView` 无条件采用 `legacy.mdl` → 主角必然加载该模型 |
| Maker 项目状态 | `maker_status_lite`：项目 bound、tap_auth/pat found、git/python/lua-lsp ready、版本 0.0.42 |
| 本地预览 | `preview run` 15 秒：`state=running → stopped`，游戏成功启动；Lua 日志到"[Save] 无存档，使用默认"（标题界面等待输入） |

**Tap 积分消耗：0**

---

## 4. 实机截图为何没拿到（CONCERNS）

- `preview status` 报 `screenshots_supported: false`：基础本地预览不支持直接截图。
- `preview validate --mode screenshot`：两次（frame 180 / 600）均判定 `bootstrap_incomplete`，黑屏率 ~98.7%。
- 根因：截图在引擎 frame 600 触发，此时 bootstrap 才走到 step 6/16（`fetching minigame data`），随后 `DownloadManager: all tasks cancelled`——**框架时序问题，与 Rust/模型改动无关**。
- `preview start`（保持运行）稳定复现 `git ls-files -- .maker-preview exit code 5`，但 `preview run` 正常——这是 Maker CLI 状态管理问题，不影响游戏本身。
- 引擎日志两个 ERROR（`DaySpecularHDR.dds`、`themis_x64.dll`）在本次改动前就存在，属环境固有项。

**判定：CONCERNS** —— 代码层已确认必然加载，但"好不好看、比例对不对、动画是否错位"必须由人在游戏内肉眼确认。

---

## 5. 用户侧看效果步骤

1. Maker 控制台：`http://127.0.0.1:58865/?projectid=701fe535-fe9a-43c2-9d2a-5300809ec8c9`
2. 点「构建与测试 / 预览」，等启动完成
3. 进入任意关卡（m01 即可），观察玩家角色
4. 重点确认三项：① 是否为石质重甲+熔岩裂缝的灰烬骑士（而非原 uuid 占位男模）；② 体型比例（scale 1.8）是否过大/过小；③ 程序化骨骼动画是否错位（该模型为 `tripo_biped` 骨骼，`Root/Hip` 体系）

如比例或朝向不对，只需调 `HeroModels.hero_knight` 的 `scale` / `yaw`，零积分、秒改。

---

## 6. 已知风险与缓解

| 风险 | 说明 | 缓解 |
|---|---|---|
| 骨骼体系不匹配 | 模型 `tripo_biped`（Root/Hip），项目程序化动画原为官方男模骨架 | 若动画错位，改走 `BoneMap`/重定向，或暂用静态姿态；不改 R1 合规判断 |
| 其余 3 名主角仍占位 | 220 积分不足以再生成；存量法师/游侠资产被 R1 禁用 | 保持缺席 → 默认占位；等有积分再按立绘生成 |
| 本地截图不可用 | 见 §4 | 以用户肉眼确认为准；不谎报 PASS |
| 会话工具表快照 | 若重启后工具消失，需重新信任/重启 | 见 `CREATE_3D_ASSET_GUIDE.md` v1.1 |

---

*主理人编排记录：本轮未生成任何资产、未改 HeroModels 之外的主角代码、未提交 git。*
