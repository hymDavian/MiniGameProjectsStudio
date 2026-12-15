# `create_3d_asset` 使用指南（TapTap Maker MCP）

> 版本：v1.1 · 2026-11-27 · 面向 A2 敌人模型导入与 B 轨主角重建
> 事实来源：`AGENTS.md`（Maker 托管策略）· `docs/assets/legacy/LEGACY_DARK_ECHO_IMPORT.md` · `.maker/assets/generated-assets.json`（本项目历史调用记录）· 本机 `@taptap/maker@0.0.42` 实测（`mcp verify` / `plugin inspect` / `mcp install`）

---

## 0. 先搞清楚：这个工具在哪儿（v1.1 已更新）

| 环境 | 能否调用 | 说明 |
|---|---|---|
| **WorkBuddy（配置层）** | ✅ 已就绪 | `~/.workbuddy/mcp.json` 已注册 `taptap-maker`，`disabled:false`，运行时 0.0.42；`mcp verify --mode self` 返回 `ok:true`，工具清单含 `create_3d_asset` 等 19 个 |
| **当前 WorkBuddy 会话（运行时）** | ❌ 仍不能 | 工具表是会话启动时的快照；连接器状态 `pending_user_trust`，UI 未信任前不注入会话。需 UI 信任 → 重连/重启后才可调用 |
| **TapTap Maker + Cursor 对话** | ✅ 能 | 项目文档指定的原生环境，无需额外信任步骤 |
| Maker 控制台「构建与测试」 | ❌ 不能 | 只做本地预览 / 远端构建 / 二维码，**不导入 FBX** |
| Maker 控制台「蓝图画布」 | ⭕ 替代路径 | 模型卡走同类 Tripo 流程，但要扣积分 |

**关键更正（v1.1）**：Maker MCP **并非不可接入 WorkBuddy**。用户提供的 `npx -y @taptap/maker install --ide codex,cursor,claude` 是遗留写法（官方帮助已注明 `--ide` 仅为兼容保留），且不含 workbuddy。正确写法是 `npx -y @taptap/maker mcp install --launcher self`：官方会**自动检测已安装 IDE**，一次写入 codex / cursor / claude / **workbuddy** 四处配置并各自备份，同时把运行时从 0.0.41 升到 0.0.42。

### 接入 WorkBuddy 的信任步骤（必须人工）

安装输出明确给出 `status: pending_user_trust`：
1. 打开 WorkBuddy MCP / 连接器设置，找到 `taptap-maker`（config_server 名）
2. 点「信任 / 启用」，使其进入 `connector-states.json` 的 `enabled` 列表（且不在 `userDisabled`）
3. **重连或重启 WorkBuddy** —— 工具表是启动快照，不重启本次会话看不到新增工具
4. 验证：`list_installed_plugins` 应出现 `taptap-maker`；会话内可搜到 `mcp__taptap-maker__create_3d_asset`

⚠️ `~/.workbuddy/connectors/<account-id>/connector-states.json` 带 AES-256-GCM 加密结构，**禁止手工编辑**，否则破坏信任链。

**结论**：A2 的模型导入可在 WorkBuddy 完成（信任并重启后），也可继续走 Maker/Cursor；WorkBuddy 这边负责准备输入、接收 `.mdl` 结果、完成代码接线与验证。四视图审批门（见 §1）不因环境改变而豁免。

---

## 1. 工具生命周期（多步状态机，不是一次调用）

`create_3d_asset` 覆盖完整 3D 生命周期，按 `action` 驱动：

```
start（启动生成 / 提交本地资产）
   ↓
query（查任务状态）
   ↓
review（返回 front/left/back/right 四视图预览）
   ↓  ⚠️ 硬性审批门：必须把预览给用户看，等明确批准
continue（用户批准后才可调用）
   ↓
option_inspect（查看候选 / 选项）
   ↓
post_process（后处理：rig / 材质等）
   ↓
local_delivery → assets/model/<uuid>/Meshes/*.mdl
```

**AGENTS.md 明文规定**：

> Never automatically continue a 3D review step. Show returned previews and wait for explicit user approval before calling `create_3d_asset` with `action="continue"`.

也就是说：**看到四视图后必须先给你看，你说继续，AI 才能调 `continue`**。任何"全自动跑完"的做法都违反项目策略。

---

## 2. 参数与输入约束（以当次工具 schema 为准）

不要凭记忆写参数——每次调用前先读取当次工具暴露的 schema。已知约定：

| 项 | 约束 |
|---|---|
| `action` | 生命周期动作：`start` / `query` / `continue` / `option_inspect` / `post_process` 等，具体枚举看 schema |
| `target_dir` | 输出目标目录，落在 `assets/model/` 下 |
| 参考图 / 本地资产路径 | 本地路径须在 `assets/` 内；本地代理会解析并把可识别的本地媒体转成 data URL 转发远端 |
| 远端 URL / data URL | 按当次 schema 支持情况传入 |
| `model_files` | 本地 runtime 会把模型文件复制/解压到 `assets/model/`，保留 remote 映射供后续编辑与构建 |
| `local_delivery` | 取可用的本地模型路径；远端结果也要保留 |

⚠️ 历史记录显示产物命名是 `assets/model/<assetId>/Meshes/*.mdl`，`generated-assets.json` 会登记 `assetId` / `taskId` / `cdnUrl` / `localPath`。

---

## 3. 本项目已验证的成功案例（照抄这个）

2026-11-26 的 `hero_knight` 是完整跑通过的样本（记录见 `.maker/assets/generated-assets.json`）：

| 阶段 | 实际值 |
|---|---|
| 参考图 | `assets/image/ref/mcp_hero_knight_reference_1k.png`（**必须在 `assets/image/` 下**，代理才能识别） |
| 流程 | `create_3d_asset` → balanced → `post_process` rig（biped） |
| asset_id | `d45ebc9fceeb4e419d44e08fd940796b` |
| rig 产物 | `model/d45ebc9fceeb4e419d44e08fd940796b/Meshes/rig-1-7becc17b-24bf-4adf-9bdb-960bc2910d56.mdl` |
| 四视图 | 同 assetId 下 `*_front/left/back/right.png`，已登记在 `generated-assets.json` |
| 材质 | `Materials/M0/ToonSimple.xml` |

骨骼注意：暗黑回响存量模型是 `Root / Hip / L_Thigh` 体系，而项目 `CharacterView` 程序化动画写的是 `Bip001`。有蒙皮的 `.mdl` 应优先播动画剪辑（idle/walk/attack），不要指望 Bip001 姿态能驱动 Tripo 骨架。

---

## 4. A2 单件敌人导入：建议照这个顺序做

目标：**用存量 GLB 做 post_process / 交付**，不重新文生 3D（省积分）。

1. **选单件**：`enemy_skeleton` ← `assets/import/dark_echo/models/monster-skeleton-c1.glb`（22 骨骼，自带 attack/idle/walk）。
2. **在 Cursor 对话里说清楚**：让 AI 调用 Maker MCP `create_3d_asset`，用本地 GLB / 已有 Tripo 资产做 **post_process / 交付**，不是重新生成；先读 schema 再传 `action` / `target_dir`。
3. **走完 review**：把 front/left/back/right 四视图发给我和你自己看；**你明确说"继续"之后**才允许 `continue`。
4. **后处理**：按需要选 rig / 材质；骨骼体系与 biped 不同时不要硬套 rig，先保留原骨架。
5. **拿到 `.mdl` 路径后交给我**：我写进 `scripts/Game/Data/LegacyModels.lua` 的 `LegacyModels.ById.enemy_skeleton.mdl`，并做本地预览验证。
6. **验证通过再批量**：其余 8 个敌人沿用同一条管线。

### 如果远端不支持本地 GLB 直传

回退顺序：① 蓝图画布模型卡 + 参考图（**扣积分**，需先豁免 R2）→ ② 本机 Blender 4.5.16 做 GLB→FBX 检视 → ③ 静态占位（无骨骼，不适合战斗单位，不推荐）。

---

## 5. 三条红线（调用前再确认一遍）

| # | 红线 | 在 `create_3d_asset` 上的体现 |
|---|---|---|
| **R1** | 存量资产禁用作玩家主角 | 本次只做敌人；任何 `hero_*` target 都不许提交 |
| **R2** | Tap 积分消耗 = 0（余额仅 220） | "本地 GLB post_process / 交付"是否计费**必须先确认**；任何生成类调用需你书面豁免 |
| **R3** | 主角必须走"概念图 → 本机重建" | 主角另走 B 轨，不在本次调用范围 |

---

## 6. 当前会话能帮到什么

| 我能做 | 我不能做 |
|---|---|
| 准备输入清单、确认资源路径存在 | 直接调用 `create_3d_asset`（工具不可用） |
| 审阅四视图预览、给出审美/风格判断 | 替你按 `continue`（必须你明确批准） |
| 把返回的 `.mdl` 路径接进代码、补 `.meta` | 确认积分扣费（需 Maker 端返回信息） |
| 跑 Lua 语法校验、静态一致性检查 | 在 Maker 里做本地预览听测/看模型 |

---

*文档版本 v1.0 · 2026-11-27 · 调用参数以 Maker MCP 当次 schema 为准*
