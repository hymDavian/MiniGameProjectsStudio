# 音效与 BGM 清单

UI Kit 默认通过 `juice/audio.ts` 调用以下文件名。
**全部缺失时模板可静默运行**，新游戏按 `60_asset_pipeline.md` 走 T1/T0/upload 接入。

## SFX（`public/audio/sfx/<id>.mp3`）

| id | 触发时机 |
|---|---|
| `ui_click` | 任意 Button 点击 |
| `ui_back` | 关闭弹窗 / 返回按钮 |
| `start_game` | StartButton 转场同帧 |
| `transition` | transition.run() 默认伴音 |
| `pause_in` | 暂停弹窗打开 |
| `pause_out` | 暂停弹窗继续 |
| `card_in` | 三选一卡片入场 |
| `card_pick` | 三选一卡片选中 |
| `result_in` | 结算页揭幕 |
| `star` | 三星弹出（每星一次） |
| `success` | 满星 / 胜利 |
| `fail` | 失败 / 错误 |
| `coin` | 金币 / 拾取 |
| `combo` | 连击 |
| `error_tick` | 输入错误抖动 |
| `toggle` | Checkbox / Radio / Slider 切换 |
| `progress_full` | 进度条填满 |

## BGM（`public/audio/bgm/<id>.mp3`）

| id | 场景 |
|---|---|
| `bgm_home` | 主页 |
| `bgm_gameplay` | 游戏中 |
| `bgm_result` | 结算页 |

BGM 切换走 `audio.bgm.crossfade('bgm_xxx', 1200)`，禁止硬切。

## 命名约定

- 全小写 + 下划线（snake_case）。
- 所有引用使用相对路径 `./audio/sfx/...`，不允许根路径 `/audio/...`。
- 体积建议：SFX ≤ 60KB / 个；BGM ≤ 800KB / 个，30s 循环。
