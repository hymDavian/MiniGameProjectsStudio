# B0 环境自检报告（full 评审 · 只读检查）

> 版本：v1 · 2026-11-27 · 对应 [`ART_EXECUTION_SPEC.md`](ART_EXECUTION_SPEC.md) §3 B0
> 执行方式：**纯只读检查**，未安装任何依赖、未修改任何配置、未调用任何生图/生成接口
> 归属：工程负责人（engineering-lead）专业域待复核；主理人按编排视角执行检查与门控判定

---

## 0. 门控判定：**FAIL**（按原规格判据）

原判据：`local3d.py check` 全绿 + ComfyUI 在线。实测两条都不满足，**不得进入 B1**。

但细分后发现原判据对本项目主角管线**过严**，详见 §3——建议改为分轨判据，待用户/工程负责人拍板。

---

## 1. 逐项检查证据

| # | 检查项 | 结果 | 证据 |
|---|---|---|---|
| 1 | `python3 外部工具/local-3d/local3d.py check` | ❌ FAIL | 退出码 1，共 17 条问题（见 §2） |
| 2 | 3D 运行时配置文件 `env3d.json` | ❌ 缺失 | `C:\Users\60175\artenv` 目录不存在；`LW_ART_ROOT` 未设置 |
| 3 | 2D venv / torch CUDA | ❌ 缺失 | 同上，`setup_local3d.py cmd_check` 探测路径即 `~/artenv/venv` |
| 4 | TripoSR 源码 / 模型权重 / `py3d` 依赖 | ❌ 缺失 | 同上；`models3d.json` 声明的权重文件均不在 |
| 5 | ComfyUI 服务 `127.0.0.1:8188` | ❌ 未监听 | `curl /system_stats` → HTTP 000；`netstat` 无 8188/8000/7860 监听 |
| 6 | 仓库内 runtime 代码 | ✅ 存在 | `local-3d/runtime/`：有 `run3d.py`、`run3d_trellis2.py`、`trellis2/` |
| 7 | Blender | ✅ 就绪 | `C:\Users\60175\AppData\Local\Programs\Blender\blender-4.5.16-windows-x64\blender.exe`（96 MB，不在 PATH） |
| 8 | GPU | ✅ 就绪 | NVIDIA RTX 4070 / 12,282 MiB / 驱动 610.88（3D 重建实测峰值约 2.3 GiB，够用） |
| 9 | 磁盘空间 | ✅ 充足 | C: 932 GB，可用 563 GB |
| 10 | 离线自测 `selftest.py` | ⚠️ 13/21 通过 | 8 项失败，其中 6 项为跨盘符路径错误（见 §3.2） |

---

## 2. `local3d.py check` 的 17 条问题（按类归并）

| 类别 | 数量 | 明细 | 与本项目关系 |
|---|---|---|---|
| `prompts.local3d.json` 缺 subject 英文描述 | 15 | `body_ahe`、`body_axiu`、`body_bandit_chief`、`body_cunzheng`、`body_han_chong`、`body_lu_wenzhao`、`body_mountain_god`、`body_peishier`、`body_qin_dachui`、`body_stone_golem`、`body_skeleton_shield`、`body_sunwan`、`body_wolf_lean`、`body_wuchang`、`body_huolang` | **无关**——全是《游戏人间》玄黄包的单位，非 tapzhizao 主角 |
| 缺 `env3d.json` | 1 | 指向 `C:\Users\60175\AppData\Local\livingworld-art\env3d.json`（`local3d.py` 口径），而 `setup_local3d.py` 默认写 `~/artenv`（两处口径不一致，安装前需确认） | **直接阻断 B 轨** |
| ComfyUI 未响应 | 1 | `http://127.0.0.1:8188` | 对 `--ref-image` 路线**可能非必需**，见 §3.1 |

---

## 3. 三个需要修订认知的关键发现

### 3.1 `--ref-image` 明确跳过 ComfyUI——原 B0 判据过严

`local3d.py` 源码第 1059–1072 行注释与实现一致：

> `--ref-image`：跳过 ComfyUI，直接把用户给的图交给 TripoSR

README 亦明确：`PATH 可绝对/仓库相对；PNG 用标准库……**跳过 ComfyUI**`。

而 `models3d.json` 的默认后端是 `trellis2`（ComfyUI 原生），`triposr` 是保留回退。因此：

| 主角管线走法 | ComfyUI 是否必需 |
|---|---|
| WorkBuddy 概念图 → `--ref-image` + **TripoSR** 重建 | ❌ 不需要（仍需 env3d.json + 权重 + py3d） |
| WorkBuddy 概念图 → `--ref-image` + 默认 **TRELLIS.2** 重建 | ✅ 需要 |
| 文字 → ComfyUI 出参考图（违反 R3，不可用） | ✅ 需要 |

**建议**：B0 判据改为分轨——A 轨无环境依赖可立即开工；B 轨按选择的主干分别判定。原判据保留为"全系统健康"上限，不作为 B1 阻断条件。**待用户/工程负责人拍板。**

### 3.2 跨盘符路径 bug：不会命中我们，但要设硬约束

`local3d.py:1101`：

```python
ref_rel = os.path.relpath(ref_image["path"], REPO_ROOT).replace(os.sep, "/")
```

这里**没有跨盘符保护**。selftest 把临时参考图放 `C:\Users\...\Temp`、仓库在 `G:`，于是 6 个用例直接抛 `ValueError: path is on mount 'C:', start on mount 'G:'`。

我们的实际路径是 `G:\MyProjects\taptap\tapzhizao\assets\image\ref\` → 仓库 `G:\MyProjects\gitee\游戏人间`，**同盘，不会触发**；`relpath` 得到 `..\..\..` 后会走 `startswith("..")` 分支回退绝对路径。

**硬约束（建议写入规格）**：主角概念图必须落在 **G: 盘**，不得从 C: 盘临时目录/桌面直接传 `--ref-image`。

### 3.3 15 个 subject 缺项是《游戏人间》自身配置债

`check` 是全量校验，读的是该项目 `targets3d.json`。即使为 tapzhizao 4 名主角补齐 subject，这 15 条仍会报。若坚持"check 全绿"判据，等于要求我们替另一个项目补 15 条英文主体描述——不合理。**进一步支持 §3.1 的分轨修订建议。**

---

## 4. 修复成本（仅估算，未执行）

走 `setup_local3d.py all` 的标准安装路径，需要落地的重资产：

1. `<root>/venv`：Python 3.12 + torch CUDA + ComfyUI 0.45 + SDXL 权重（2D 产线）
2. `<root>/py3d`：独立 3D 推理依赖（含锁定的 `transformers==4.46.3`）
3. `<root>/TripoSR`：固定 commit 源码
4. `<root>/models3d/`：1.68 GB 权重 + DINO config
5. `<root>/env3d.json`：由 `setup_local3d.py check` 写出

磁盘 563 GB 可用、GPU 12 GB 够用，**硬件不是瓶颈**；成本主要是数 GB 下载与首次冷启动（README 实测最长约 5.4 min）。

⚠️ 安装前必须先确认 `env3d.json` 口径：`local3d.py` 读 `C:\Users\60175\AppData\Local\livingworld-art\env3d.json`，`setup_local3d.py` 默认写 `~/artenv/env3d.json`——**两处不一致**，需工程负责人确认用哪个 root，否则装完仍然 check 失败。

---

## 5. 决策选项（请拍板）

| 选项 | 内容 | 前置 | 判断 |
|---|---|---|---|
| **① 先推 A 轨（推荐）** | 立即做 BGM 接线 + 敌人存量（先 1 后批）+ NPC 2D 复用 | 零环境依赖、零 Tap 积分 | 能最快解决"能听/能看"，且不受 B0 FAIL 阻断 |
| **② 授权装本机 3D 环境** | 跑 `setup_local3d.py all`，确认 root 口径后安装 | 用户明确授权（写盘 + 网络下载） | 主角管线的必要投入，但不是今天就能见效果 |
| **③ 并行** | A 轨先做，同时后台装 3D 环境 | 同 ② | 效率最高，但需同时授权两件事 |

**主理人建议**：选 ①。B 轨的 FAIL 是"环境未装"而非"路线不通"——不该让它卡住本来零依赖的 A 轨；等 A 轨交付后再决定是否投入环境安装。

---

## 6. 门控记录

| 门 | 判定 | 阻塞项 |
|---|---|---|
| **B0** | **FAIL** | env3d.json / 3D 运行时 / ComfyUI 三项缺失；另登记跨盘符 bug 与 env3d 路径口径冲突为 CONCERNS |
| A1 / A2 / A3 | 未开始 | — |
| B1 / B2 / B3 | 未开始（受 B0 阻断） | — |

---

*报告版本 v1.0 · 2026-11-27 · 检查过程未安装、未修改、未生成*
